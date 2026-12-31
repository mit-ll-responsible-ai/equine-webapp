# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
"""The pretrained encoders of pictures, videos and sound that a training can use"""
import json
import os
import shutil
import tempfile
import threading
import uuid
from contextlib import contextmanager
from pathlib import Path

import torch
from huggingface_hub import snapshot_download
from PIL import Image
from safetensors.torch import load_file
from torch.nn.modules.module import register_module_parameter_registration_hook
from transformers import AutoConfig, AutoModel, PreTrainedModel

from equine_webapp.architectures import PADDING, Reader, build_network, get_network_type, load_processor
from equine_webapp.media import MAX_SECONDS
from equine_webapp.utils import SERVER_CONFIG, get_file_path

MODALITIES = {"picture": "pictures", "video": "videos", "sound": "sound"}
MODALITIES_FILE = "modalities.json" # in the folder of an uploaded encoder: which of these it can read
VIDEO_FRAMES = 16 # of each video, unless an encoder needs another number
MAX_SIDE = 1024 # of the pictures that an encoder reads

# The names of the files of an encoder at huggingface.co. It has one of each group
ENCODER_FILES = (("config.json",), ("model.safetensors", "pytorch_model.bin"), ("preprocessor_config.json", "video_preprocessor_config.json"))

# The encoders of huggingface.co that the training page offers: what it calls them, what they read and their version
PUBLIC_ENCODERS = {
    "facebook/dinov2-small": ("DINOv2 small (88 MB)", ("picture", "video"), "ed25f3a31f01632728cabb09d1542f84ab7b0056"),
    "facebook/dinov2-base": ("DINOv2 base (346 MB)", ("picture", "video"), "f9e44c814b77203eaa57a6bdbbd535f21ede1415"),
    "openai/whisper-tiny": ("Whisper tiny (151 MB)", ("sound",), "169d4a4341b33bc18d8881c4b69c2e104e1cc0af"),
}

# The parts of models such as CLIP or Whisper that read pictures or sound
PICTURE_PARTS, SOUND_PARTS = ("vision_model",), ("audio_model", "encoder")


def list_encoders():
    """List the uploaded encoders and then the public ones: the name, what the page calls it and the modalities of each."""
    uploaded = []
    for folder in sorted(Path(SERVER_CONFIG.ENCODER_FOLDER_PATH).iterdir()):
        if not folder.name.startswith("."):
            uploaded.append((folder.name, folder.name, json.loads((folder / MODALITIES_FILE).read_text())))
    return uploaded + [(name, title, modalities) for name, (title, modalities, _) in PUBLIC_ENCODERS.items()]


def save_encoder(name, files):
    """Save the uploaded files of an encoder in a folder with its name, once the server has read them. Returns the
    modalities that it can read."""
    name = name.strip()
    if name == "" or name.startswith("."):
        raise ValueError("The encoder needs a name that does not start with a dot.")
    folder = get_file_path(SERVER_CONFIG.ENCODER_FOLDER_PATH, name)
    taken = ValueError(f"The server already has an encoder with the name '{name}'. Choose another name.")
    if os.path.exists(folder):
        raise taken
    known = [file for names in ENCODER_FILES for file in names]
    others = [file.filename for file in files if file.filename not in known]
    if others:
        raise ValueError(f"'{others[0]}' is no file of an encoder. Select config.json, preprocessor_config.json and model.safetensors or pytorch_model.bin.")
    partial_folder = os.path.join(SERVER_CONFIG.ENCODER_FOLDER_PATH, f".{uuid.uuid4().hex}")
    os.mkdir(partial_folder)
    try:
        for file in files:
            file.save(os.path.join(partial_folder, file.filename))
        candidates = list_modalities(read_processor(partial_folder))
        modalities, refusals = [], []
        for modality in candidates:
            try:
                read_encoder(partial_folder, modality)
                modalities.append(modality)
            except ValueError as error:
                refusals.append(error)
        if not modalities:
            raise refusals[0]
        Path(partial_folder, MODALITIES_FILE).write_text(json.dumps(modalities))
        try:
            os.rename(partial_folder, folder)
        except OSError as error:
            if os.path.isdir(folder): # another upload took the name meanwhile
                raise taken from error
            raise
        return modalities
    finally:
        shutil.rmtree(partial_folder, ignore_errors=True)


def get_encoder_folder(name):
    """Get the folder with the files of an encoder. Those of a public one are downloaded unless they are there."""
    if name is None:
        raise ValueError("Choose an encoder.")
    if name not in PUBLIC_ENCODERS:
        folder = get_file_path(SERVER_CONFIG.ENCODER_FOLDER_PATH, name)
        if not os.path.isdir(folder):
            raise ValueError(f"The encoder '{name}' is not on the server. Upload it or choose another one.")
        return folder

    title, _, version = PUBLIC_ENCODERS[name]
    try:
        return snapshot_download(name, revision=version, allow_patterns=["config.json", "model.safetensors", "preprocessor_config.json"], token=False)
    except Exception as error:
        raise ValueError(
            f"The server could not download {title} from huggingface.co: {error} "
            "If the server has no internet access, download the encoder's files elsewhere and upload them here."
        ) from error


@contextmanager
def refusals():
    try:
        yield
    except Exception as error:
        raise ValueError(f"The server cannot use this encoder. It must be one that the transformers library can load without extra code. The reason: {error}") from error


def read_processor(folder):
    absent = [" or ".join(names) for names in ENCODER_FILES if not any(Path(folder, name).is_file() for name in names)]
    if absent:
        raise ValueError(f"The encoder has no {' and no '.join(absent)}. Choose another one, or upload it with all its files.")
    with refusals():
        path = [path for path in (Path(folder, name) for name in ENCODER_FILES[2]) if path.is_file()][-1] # that of a video processor if there are two
        return load_processor(json.loads(path.read_text(encoding="utf-8")))


def list_modalities(processor):
    return ["sound"] if hasattr(processor, "sampling_rate") else ["picture", "video"]


def read_encoder(folder, modality):
    """Read an encoder from its files and check that the server can use it for a modality of a TransformersEncoder.
    Returns the arguments of a TransformersEncoder that describe it, its weights, and its Reader."""
    processor = read_processor(folder)
    if modality not in list_modalities(processor):
        raise ValueError(f"This encoder reads {' or '.join(MODALITIES[reads] for reads in list_modalities(processor))}, and the data is {MODALITIES[modality]}. Choose another one.")
    with refusals():
        config, part, weights = load_weights(folder, SOUND_PARTS if modality == "sound" else PICTURE_PARTS)
        network = build_network(config, part, weights)
        reader = Reader(network, processor, count_frames(network.config, modality))
        shape, num_features = check_encoder(reader, modality)
    return {
        "modality": modality,
        "shape": shape,
        "config": config,
        "processor": json.loads(processor.to_json_string()),
        "weights": {name: [str(weight.dtype).removeprefix("torch."), list(weight.shape)] for name, weight in weights.items()},
        "part": part,
        "frames": reader.frames,
        "num_features": num_features,
    }, weights, reader


@contextmanager
def refuse_networks_over(size):
    """Stop building a network in this thread once it has more weights than a file of this many bytes can hold."""
    thread, count = threading.get_ident(), 0

    def add(module, name, weight):
        nonlocal count
        if weight is not None and threading.get_ident() == thread:
            count += weight.numel()
            if count > size:
                raise ValueError("Its config.json describes a network with more weights than the file of weights holds. Upload the files of one encoder together.")

    with register_module_parameter_registration_hook(add):
        yield


def load_weights(folder, parts):
    """Load the weights of an encoder with the names of published files. Returns the config, the part of the library's
    model for that config which is the encoder, and the weights."""
    size = max(path.stat().st_size for path in (Path(folder, name) for name in ENCODER_FILES[1]) if path.is_file())
    with refuse_networks_over(size), torch.device("meta"): # takes no memory for the weights
        AutoModel.from_config(AutoConfig.from_pretrained(folder, local_files_only=True, trust_remote_code=False), trust_remote_code=False)
    model, report = AutoModel.from_pretrained(folder, dtype=torch.float32, output_loading_info=True, local_files_only=True, trust_remote_code=False)
    part = next((part for part in parts if isinstance(getattr(model, part, None), PreTrainedModel)), "")
    encoder, prefix = (getattr(model, part), f"{part}.") if part else (model, "")
    missing = sorted(name.removeprefix(prefix) for name in report["missing_keys"] if name.startswith(prefix))
    if missing and all(name.startswith("pooler.") for name in missing):
        encoder.pooler = None
    elif missing:
        raise ValueError(f"Its file of weights lacks some that it needs, such as {missing[0]}.")
    with tempfile.TemporaryDirectory() as copy:
        encoder.save_pretrained(copy)
        weights = load_file(os.path.join(copy, "model.safetensors"))
    config = encoder.config
    try:
        stands_alone = get_network_type(config, "")[0] is type(encoder)
    except ValueError: # the library has no model for the config of this part
        stands_alone = False
    if not stands_alone:
        config = model.config
    return json.loads(config.to_json_string(use_diff=False)), "" if stands_alone else part, weights


def count_frames(config, modality):
    """Get the number of frames that a network for videos reads together, or 0 for a network that reads one picture."""
    if hasattr(config, "frames_per_clip"): # it reads any number of tubelets
        return config.tubelet_size if modality == "picture" else VIDEO_FRAMES
    return getattr(config, "num_frames", 0)


def check_encoder(reader, modality):
    """Refuse an encoder that a model could not use. Returns the shape of its inputs and the number of its outputs."""
    noise = torch.Generator().manual_seed(0)
    if modality == "sound":
        rate = reader.processor.sampling_rate
        inputs, shape = torch.randint(-9000, 9000, (2, 2 * rate), dtype=torch.int16, generator=noise), [MAX_SECONDS * rate]
        inputs[1, rate:] = PADDING # one second shorter
    else:
        steps = reader.processor.to_dict()
        side = max((side or 0 for step in ("size", "crop_size", "pad_size") for side in dict(steps.get(step) or {}).values()), default=0)
        if side > MAX_SIDE:
            raise ValueError(f"Its preprocessor_config.json has a size of {side:,}, and the server allows at most {MAX_SIDE:,}.")
        pixels = torch.randint(0, 256, (2, 12, 16, 3), dtype=torch.uint8, generator=noise).numpy()
        pictures = [Image.fromarray(pixels[0]).resize((640, 480)), Image.fromarray(pixels[1]).resize((200, 300))]
        parts = [reader.cut(picture) for picture in pictures]
        if parts[0].dim() != 3 or parts[0].shape != parts[1].shape:
            raise ValueError(f"It cuts pictures of 640 x 480 and 200 x 300 pixels to the shapes {tuple(parts[0].shape)} and {tuple(parts[1].shape)}, and they must be equal.")
        inputs = torch.stack(parts)
        expected = torch.stack([reader.process(picture) for picture in pictures])
        level = (expected.max() - expected.min()).item() / 255
        if not torch.allclose(reader.normalize(inputs), expected, atol=1.01 * level, rtol=0): # a processor that rounds later differs by up to one of 256 levels
            raise ValueError("Its preprocessor_config.json asks for steps that the server does not know.")
        if modality == "video":
            inputs = inputs[:, None].repeat(1, reader.frames or VIDEO_FRAMES, 1, 1, 1)
        shape = list(inputs.shape[1:])
    features = reader.read(modality, inputs)
    if features.dim() != 2 or len(features) != 2 or not features.isfinite().all():
        raise ValueError(f"It gives numbers of shape {tuple(features.shape)} for 2 inputs, and they must be 2 rows of finite numbers.")
    if not torch.equal(features, reader.read(modality, inputs)):
        raise ValueError("It gives other numbers when it reads the same input again.")
    if torch.equal(features[0], features[1]):
        raise ValueError("It gives the same numbers for different inputs.")
    return shape, features.shape[1]
