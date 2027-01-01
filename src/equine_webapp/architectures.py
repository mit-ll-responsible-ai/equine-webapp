# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
import hashlib
import json
import math
import tempfile
from pathlib import Path

import equine as eq
import torch
from torchvision.transforms.functional import pil_to_tensor
from transformers import AutoConfig, AutoFeatureExtractor, AutoImageProcessor, AutoModel, AutoVideoProcessor
from transformers.video_processing_utils import BaseVideoProcessor

PADDING = -2**15 # what follows the samples of a recording that is shorter than the input of its encoder
MAX_KNOWN = 50_000 # outputs of an encoder that a model keeps


@eq.embedding_architecture("webapp.sequential_mlp")
class SequentialMLP(torch.nn.Sequential):
    """
    Linear layers with a ReLU between each two, numbered 0, 2, 4 and so on as in a plain
    torch.nn.Sequential. sizes holds the number of input features, the width of each hidden
    layer and the number of outputs.
    """
    def __init__(self, sizes: list[int]):
        layers = []
        for i in range(len(sizes) - 1):
            layers.append(torch.nn.Linear(sizes[i], sizes[i + 1]))
            if i < len(sizes) - 2:
                layers.append(torch.nn.ReLU())
        super().__init__(*layers)


@eq.embedding_architecture("webapp.transformers_encoder")
class TransformersEncoder(torch.nn.Module):
    """
    An encoder of the transformers library, whose weights stay as they are, and a linear layer on its output.

    modality says what the input is: "picture" for the bytes of pictures as the encoder's processor cuts them, "video"
    for some frames of a video, each like such a picture, or "sound" for 16-bit samples, with PADDING after the end of a
    recording. shape is that of one input.

    config and processor hold what the encoder's config.json and preprocessor_config.json say. weights holds the type and
    the shape of each tensor in its model.safetensors, under the names in that file: the names inside the network change
    between releases of transformers. part names the part of the library's model that is the encoder, if it is not all of
    it. frames is the number of frames that the encoder reads together, or 0 if it reads one picture. num_features is the
    number of its outputs.
    """
    def __init__(self, modality: str, shape: list[int], config: dict, processor: dict, weights: dict, part: str, frames: int, num_features: int, emb_out_dim: int):
        super().__init__()
        self.modality, self.shape = modality, tuple(shape)
        self.config, self.processor, self.part, self.frames = config, processor, part, frames
        self.weights = torch.nn.Module()
        for name, (dtype, size) in weights.items():
            self.weights.register_buffer(to_buffer_name(name), torch.empty(size, dtype=getattr(torch, dtype)))
        self.head = torch.nn.Linear(num_features, emb_out_dim)
        self.readers = [] # the encoder, once it is needed; it shares the memory of the weights
        self.known = None # the encoder's output for each input so far, by its digest, if it is a dictionary

    def forward(self, inputs):
        expected = torch.int16 if self.modality == "sound" else torch.uint8
        if inputs.dtype != expected or inputs.shape[1:] != self.shape:
            raise ValueError(f"This model reads a {self.modality} as {expected} of shape {self.shape}, and the data is {inputs.dtype} of shape {tuple(inputs.shape[1:])}. Upload {self.modality} files.")
        if self.known is None:
            return self.head(self.encode(inputs))
        if len(self.known) > MAX_KNOWN:
            self.known.clear()
        digests = [hashlib.sha256(one.numpy().tobytes()).digest() for one in inputs.cpu()]
        new = {digest: one for digest, one in zip(digests, inputs) if digest not in self.known}
        if new:
            self.known.update(zip(new, self.encode(torch.stack(list(new.values())))))
        return self.head(torch.stack([self.known[digest] for digest in digests]))

    def get_reader(self):
        if not self.readers:
            weights = {to_weight_name(name): weight for name, weight in self.weights.named_buffers()}
            self.readers.append(Reader(build_network(self.config, self.part, weights), load_processor(self.processor), self.frames))
        return self.readers[0]

    def encode(self, inputs):
        """Get the output of the encoder for inputs, a few at a time."""
        return torch.cat([self.get_reader().read(self.modality, few) for few in inputs.split(16)])


def to_buffer_name(name):
    """A buffer cannot have a dot in its name."""
    return name.replace(".", "/")


def to_weight_name(name):
    return name.replace("/", ".")


def cut_padding(samples):
    """Get the samples of a recording without the PADDING after them."""
    padding = (samples == PADDING).nonzero()
    return samples[:padding[0]] if len(padding) else samples


class FirstToken(torch.nn.Module):
    """What a network without weights for its pooler has as its pooled output"""
    def forward(self, hidden_states):
        return hidden_states[:, 0]


def get_network_type(config, part):
    """Get the class and the config of the library's model for a config, or of the named part of it."""
    with torch.device("meta"): # takes no memory for the weights
        model = AutoModel.from_config(config, trust_remote_code=False)
    network = getattr(model, part) if part else model
    return type(network), network.config


def build_network(config, part, weights):
    """Build the network of an encoder from what its config.json says and its weights, whose memory it shares."""
    network_type, config = get_network_type(AutoConfig.for_model(**config), part)
    network, report = network_type.from_pretrained(None, config=config, state_dict=weights, output_loading_info=True)
    missing = sorted(report["missing_keys"])
    if missing and all(name.startswith("pooler.") for name in missing):
        network.pooler = FirstToken()
    elif missing:
        raise ValueError(f"model.safetensors lacks weights that the encoder needs, such as {missing[0]}.")
    return network.eval()


def load_processor(steps):
    """Get the processor of an encoder from what its preprocessor_config.json says."""
    kind, name = AutoImageProcessor, "preprocessor_config.json"
    if "video_processor_type" in steps:
        kind, name = AutoVideoProcessor, "video_preprocessor_config.json"
    elif "sampling_rate" in steps:
        kind = AutoFeatureExtractor
    with tempfile.TemporaryDirectory() as folder:
        Path(folder, name).write_text(json.dumps(steps))
        return kind.from_pretrained(folder, local_files_only=True, trust_remote_code=False)


class Reader:
    """The network and the processor of an encoder, which turn inputs into rows of numbers"""
    def __init__(self, network, processor, frames):
        self.network, self.processor, self.frames = network, processor, frames

    def cut(self, picture):
        """Resize and crop a picture as the processor does. Returns its bytes."""
        later = {step: False for step in ("do_rescale", "do_normalize", "do_flip_channel_order") if hasattr(self.processor, step)}
        return self.process(picture, **later).to(torch.uint8)

    def process(self, picture, **options):
        """Get what the processor makes of one picture."""
        if isinstance(self.processor, BaseVideoProcessor):
            video = pil_to_tensor(picture)[None]
            pixels = self.processor(videos=[video], do_sample_frames=False, return_tensors="pt", **options)["pixel_values_videos"]
        else:
            pixels = self.processor(images=picture, return_tensors="pt", **options)["pixel_values"]
        return pixels.reshape(-1, *pixels.shape[-3:])[0] # some give one batch of one video

    def normalize(self, pictures):
        """Do with cut pictures what the processor does after that."""
        pixels = pictures.to(torch.float32)
        if getattr(self.processor, "do_rescale", False):
            pixels = pixels * self.processor.rescale_factor
        if getattr(self.processor, "do_normalize", False):
            mean, std = (torch.tensor(values, device=pixels.device)[:, None, None] for values in (self.processor.image_mean, self.processor.image_std))
            pixels = (pixels - mean) / std
        if getattr(self.processor, "do_flip_channel_order", False):
            pixels = pixels.flip(-3)
        return pixels

    @torch.no_grad()
    def read(self, modality, inputs):
        """Get one row of numbers for each input."""
        if modality == "sound":
            return torch.cat([self.read_recording(recording) for recording in inputs])
        pixels = self.normalize(inputs)
        if self.frames:
            if modality == "picture": # a video of equal frames
                pixels = pixels[:, None].expand(-1, self.frames, -1, -1, -1)
            return self.run_pixels(pixels)
        if modality == "picture":
            return self.run_pixels(pixels)
        return torch.stack([self.run_pixels(frames).mean(0) for frames in pixels]) # the mean over the frames of each video

    def read_recording(self, samples):
        """Get the numbers of a recording without its padding."""
        waveform = cut_padding(samples).cpu().numpy() / 2**15
        inputs = self.processor(waveform.astype("float32"), sampling_rate=self.processor.sampling_rate, return_attention_mask=True, return_tensors="pt")
        return self.run(**inputs.to(samples.device))

    def run(self, **inputs):
        """Get the pooled output of the network, or the mean of its last output over the places that the attention mask of
        the inputs covers, all without one."""
        output = self.network(**inputs)
        pooled = getattr(output, "pooler_output", None)
        if pooled is not None:
            return pooled.flatten(1)
        last = output.last_hidden_state
        if last.dim() != 3:
            return last.flatten(2).mean(2)
        mask = inputs.get("attention_mask", torch.ones(1, 1))
        return last[:, :math.ceil(int(mask.sum()) * last.shape[1] / mask.shape[1])].mean(1)

    def run_pixels(self, pixels):
        if self.network.main_input_name == "pixel_values_videos":
            return self.run(pixel_values_videos=pixels, skip_predictor=True)
        return self.run(pixel_values=pixels)
