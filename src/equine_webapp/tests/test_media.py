# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
"""Models on pretrained encoders, from the files of pictures, videos and recordings that people upload"""
import io
import json
import os
import shutil
import subprocess
import sys
import wave
import zipfile
from pathlib import Path
from types import SimpleNamespace

import av
import numpy as np
import pytest
import torch
from PIL import Image
from transformers import AutoConfig, AutoModel

from equine_webapp import architectures, encoders, media, utils
from equine_webapp.architectures import Reader, cut_padding
from equine_webapp.graphql import mutation_resolvers
from equine_webapp.tests.utils import TEST_MODEL, assert_test_matches_inference, post_graphql, upload
from equine_webapp.utils import SERVER_CONFIG, load_model

START_TRAINING = """
    mutation Test($type: InputType!, $encoder: String = "mine", $model: String! = "EquineGP", $files: [String!]! = ["data.zip"], $supportSize: Int) {
      startTraining(
        newModelName: "trained", trainModelType: $model, sampleFilenames: $files, inputType: $type, encoder: $encoder,
        episodes: 5, supportSize: $supportSize, replace: true
      ) { success warnings }
    }
"""
RUN = """
    mutation Test($files: [String]!) {
      runInference(modelName: "trained", sampleFilenames: $files) {
        runId samples { inputData { file dataIndex } labels { label confidence } ood }
      }
    }
"""
UPLOAD_ENCODER = "mutation Test($name: String!, $files: [Upload!]!) { uploadEncoder(name: $name, files: $files) { inputTypes } }"

SMALL = {"num_attention_heads": 2, "num_hidden_layers": 1}
VISION = {"hidden_size": 16, "image_size": 32, "intermediate_size": 16, "patch_size": 16, **SMALL}
TEXT = {"hidden_size": 16, "intermediate_size": 16, "vocab_size": 20, **SMALL}
PICTURES = {"image_processor_type": "BitImageProcessor", "size": {"shortest_edge": 32}, "crop_size": 32}
WAVES = {"feature_extractor_type": "Wav2Vec2FeatureExtractor", "sampling_rate": 8000, "do_normalize": True}
SPECTRA = {"feature_extractor_type": "WhisperFeatureExtractor", "sampling_rate": 8000, "feature_size": 8, "chunk_length": 2, "n_fft": 200, "hop_length": 80}
# a tiny encoder of each family: the config, the processor and what it reads
FAMILIES = {
    "dinov2": ({"hidden_size": 16, "image_size": 32, "patch_size": 16, **SMALL}, PICTURES, "picture"),
    "clip": ({"projection_dim": 8, "text_config": TEXT, "vision_config": VISION}, PICTURES, "picture"),
    "ijepa": (VISION, {"image_processor_type": "ViTImageProcessor", "size": {"height": 32, "width": 32}}, "picture"),
    "resnet": ({"depths": [1, 1], "embedding_size": 8, "hidden_sizes": [8, 16], "layer_type": "basic"}, PICTURES, "picture"),
    "vjepa2": (
        {"crop_size": 32, "hidden_size": 48, "patch_size": 16, "pred_hidden_size": 24, "pred_num_attention_heads": 2, "pred_num_hidden_layers": 1, **SMALL},
        {"video_processor_type": "VJEPA2VideoProcessor", "crop_size": 32}, "video",
    ),
    "videomae": (
        {**VISION, "num_frames": 4, "decoder_hidden_size": 16, "decoder_num_attention_heads": 2, "decoder_num_hidden_layers": 1},
        {"image_processor_type": "VideoMAEImageProcessor", "size": {"shortest_edge": 32}, "crop_size": {"height": 32, "width": 32}}, "video",
    ),
    "wav2vec2": ({**TEXT, "conv_dim": [8, 8], "conv_kernel": [10, 4], "conv_stride": [40, 4], "num_conv_pos_embeddings": 16, "num_conv_pos_embedding_groups": 2}, WAVES, "sound"),
    "whisper": (
        {"d_model": 16, "decoder_attention_heads": 2, "decoder_ffn_dim": 16, "decoder_layers": 1, "encoder_attention_heads": 2, "encoder_ffn_dim": 16, "encoder_layers": 1, "max_source_positions": 100, "num_mel_bins": 8, "vocab_size": 60, "pad_token_id": 0, "bos_token_id": 1, "eos_token_id": 2, "decoder_start_token_id": 3},
        SPECTRA, "sound",
    ),
}


@pytest.fixture(autouse=True)
def train_in_this_process(monkeypatch):
    monkeypatch.setattr(mutation_resolvers, "run_in_training_process", lambda function, *args: function(*args))


@pytest.fixture(autouse=True)
def remove_encoders():
    yield
    for name in os.listdir(SERVER_CONFIG.ENCODER_FOLDER_PATH):
        shutil.rmtree(os.path.join(SERVER_CONFIG.ENCODER_FOLDER_PATH, name))


def write_encoder(folder, family="dinov2"):
    """Write the files of an encoder with random weights, as people find them at huggingface.co."""
    config, processor, _ = FAMILIES[family]
    AutoModel.from_config(AutoConfig.for_model(family, **config)).save_pretrained(folder)
    name = "video_preprocessor_config.json" if "video_processor_type" in processor else "preprocessor_config.json"
    Path(folder, name).write_text(json.dumps(processor))
    return folder


def upload_encoder(client, folder, name="mine"):
    files = sorted(Path(folder).iterdir())
    response = client.post("/graphql", data={
        "operations": json.dumps({"query": UPLOAD_ENCODER, "variables": {"name": name, "files": [None] * len(files)}}),
        "map": json.dumps({str(i): [f"variables.files.{i}"] for i in range(len(files))}),
        **{str(i): (io.BytesIO(file.read_bytes()), file.name) for i, file in enumerate(files)},
    }).json
    return response["errors"][0]["message"] if "errors" in response else None


def make_picture(level, kind="png", size=(40, 30), **options):
    """A noisy picture that is mostly red for a level of 0 and mostly blue for 1"""
    noise = np.random.default_rng(level).integers(0, 60, (size[1], size[0], 3)) + np.array([[180, 0, 0], [0, 0, 180]][level % 2])
    file = io.BytesIO()
    Image.fromarray(noise.astype(np.uint8)).save(file, kind, **options)
    return file.getvalue()


def make_video(level, count=20, kind="mp4"):
    """A gray video that gets brighter by 10 with each frame, with a bar whose place and width are those of the level"""
    file = io.BytesIO()
    with av.open(file, "w", format=kind) as video:
        stream = video.add_stream("mjpeg" if kind == "avi" else "mpeg4", rate=10)
        stream.width, stream.height, stream.pix_fmt = 64, 48, "yuvj420p" if kind == "avi" else "yuv420p"
        for i in range(count):
            pixels = np.full((48, 64, 3), 10 * i + 20, np.uint8)
            bar = pixels[:, :level + 1] if level % 2 else pixels[:level]
            bar[:] = 235
            for packet in stream.encode(av.VideoFrame.from_ndarray(pixels, format="rgb24")):
                video.mux(packet)
        for packet in stream.encode():
            video.mux(packet)
    return file.getvalue()


def make_sound(level, seconds=1.0, rate=22050, channels=2):
    """A tone of 300 or 1500 Hz with some noise"""
    time = np.arange(int(seconds * rate)) / rate
    samples = 9000 * np.sin(2 * np.pi * [300, 1500][level % 2] * time) + np.random.default_rng(level).normal(0, 300, len(time))
    return make_wav(samples, rate, channels)


def make_wav(samples, rate, channels):
    file = io.BytesIO()
    with wave.open(file, "wb") as sound:
        sound.setnchannels(channels)
        sound.setsampwidth(2)
        sound.setframerate(rate)
        sound.writeframes(np.repeat(samples.astype("<i2")[:, None], channels, 1).tobytes())
    return file.getvalue()


def make_zip(files):
    file = io.BytesIO()
    with zipfile.ZipFile(file, "w") as archive:
        for name, content in files.items():
            archive.writestr(name, content)
    return file.getvalue()


MAKERS = {"picture": (make_picture, "png"), "video": (make_video, "mp4"), "sound": (make_sound, "wav")}


def make_data(modality, count=16):
    make, kind = MAKERS[modality]
    return {f"data/{['even', 'odd'][i % 2]}/{i}.{kind}": make(i) for i in range(count)}


def train(client, modality="picture", data=None, **variables):
    upload(client, "uploadFile", "data.zip", make_zip(make_data(modality) if data is None else data))
    return post_graphql(client, START_TRAINING, type=modality, **variables)


def get_refusal(response):
    error, = response["errors"]
    return error["extensions"]["argument"], error["message"]


def run_in_a_new_process(inputs, path):
    """Get what the trained model predicts after a new process opened it."""
    torch.save(inputs, path)
    code = "import sys, torch; from equine_webapp.utils import load_model; torch.save(load_model('trained').predict(torch.load(sys.argv[1])).classes, sys.argv[1])"
    subprocess.run([sys.executable, "-c", code, str(path)], check=True, env={**os.environ, "TESTING": "True"})
    return torch.load(path)


@pytest.mark.parametrize("model_type", ["EquineGP", "EquineProtonet"])
@pytest.mark.parametrize("family, modality", [*((family, reads) for family, (_, _, reads) in FAMILIES.items()), ("dinov2", "video"), ("vjepa2", "picture"), ("videomae", "picture")])
def test_an_encoder_of_each_family_makes_a_model_that_opens_again(client, tmp_path, family, modality, model_type):
    assert upload_encoder(client, write_encoder(tmp_path / "encoder", family)) is None
    assert train(client, modality, model=model_type)["data"]["startTraining"]["success"]

    model = load_model("trained")
    assert model.get_label_names() == ["even", "odd"]
    summary = post_graphql(client, '{ modelSummary(modelName: "trained") { inputType } }')["data"]["modelSummary"]
    assert summary == {"inputType": modality}

    make, kind = MAKERS[modality]
    upload(client, "uploadFile", "new.zip", make_zip({f"deep/er/{i}.{kind}": make(i) for i in range(100, 103)}))
    upload(client, "uploadFile", f"one.{kind}", make(103))
    run = post_graphql(client, RUN, files=["new.zip", f"one.{kind}"])["data"]["runInference"]
    assert [sample["inputData"]["file"] for sample in run["samples"]] == [*(f"new.zip/deep/er/{i}.{kind}" for i in range(100, 103)), f"one.{kind}"]

    inputs = utils.get_sample_from_data_index(run["runId"], 0)[1].dataset.tensors[0]
    shown = torch.tensor([[label["confidence"] for label in sample["labels"]] for sample in run["samples"]])
    torch.testing.assert_close(run_in_a_new_process(inputs, tmp_path / "inputs.pt"), shown, atol=1e-5, rtol=0)


@pytest.mark.parametrize("model_type", ["EquineGP", "EquineProtonet"])
def test_a_test_reads_the_classes_from_the_folders(client, tmp_path, model_type):
    upload_encoder(client, write_encoder(tmp_path))
    train(client, model=model_type)
    data = {f"new/{name}/{i}.png": make_picture(i) for name, i in [("even", 100), ("even", 102), ("even", 103), ("odd", 101), ("odd", 105)]} # 103 is an odd one
    upload(client, "uploadFile", "new.zip", make_zip(data))
    result = post_graphql(client, TEST_MODEL, modelName="trained", filenames=["new.zip"])["data"]["testModel"]
    samples = post_graphql(client, RUN, files=["new.zip"])["data"]["runInference"]["samples"]
    assert_test_matches_inference(result, samples, [name.split("/")[1] for name in data], ["even", "odd"], [f"new.zip/{name}" for name in data])
    assert client.get(f"/api/render-image/inference/{result['runId']}/0").content_type == "image/png"


@pytest.mark.parametrize("data, message", [
    ({"cats/1.png": b""}, "classes that the model does not know, such as cats. It knows even, odd."),
    ({"1.png": b""}, "'new.zip/1.png' has no class"),
    ({"even/1.txt": b""}, "'new.zip' has no pictures"),
])
def test_files_that_cannot_test_a_model_are_refused(client, tmp_path, data, message):
    upload_encoder(client, write_encoder(tmp_path))
    train(client)
    upload(client, "uploadFile", "new.zip", make_zip({name: content or make_picture(0) for name, content in data.items()}))
    error, = post_graphql(client, TEST_MODEL, modelName="trained", filenames=["new.zip"])["errors"]
    assert message in error["message"]


@pytest.mark.parametrize("family", FAMILIES)
def test_the_weights_of_an_encoder_stay_as_they_were_published(client, tmp_path, family):
    write_encoder(tmp_path / "encoder", family)
    upload_encoder(client, tmp_path / "encoder")
    modality = FAMILIES[family][2]
    train(client, modality)
    network = load_model("trained").embedding_model
    published = AutoModel.from_pretrained(tmp_path / "encoder")
    published = getattr(published, network.part or {"clip": "vision_model"}.get(family, ""), published)
    expected = published.state_dict()
    assert expected
    for name, weight in network.get_reader().network.state_dict().items():
        assert torch.equal(weight, expected[name]), name
    trained = {id(parameter) for parameter in network.parameters()}
    assert trained == {id(parameter) for parameter in network.head.parameters()}


@pytest.mark.parametrize("model_type", ["EquineGP", "EquineProtonet"])
def test_a_training_reads_each_input_once(client, tmp_path, monkeypatch, model_type):
    upload_encoder(client, write_encoder(tmp_path))
    counts, read = [], Reader.read
    monkeypatch.setattr(Reader, "read", lambda self, modality, inputs: counts.append(len(inputs)) or read(self, modality, inputs))
    train(client, model=model_type)
    assert sum(counts) == 16 + 4 # the training data, and two noisy pictures twice in the check of the encoder


def test_an_opened_model_reads_each_input_once(client, tmp_path, monkeypatch):
    upload_encoder(client, write_encoder(tmp_path))
    train(client)
    upload(client, "uploadFile", "new.zip", make_zip({f"{i}.png": make_picture(i) for i in range(100, 103)}))
    counts, read = [], Reader.read
    monkeypatch.setattr(Reader, "read", lambda self, modality, inputs: counts.append(len(inputs)) or read(self, modality, inputs))
    answers = [post_graphql(client, RUN, files=["new.zip"])["data"]["runInference"]["samples"] for _ in range(2)]
    assert answers[0] == answers[1]
    before = sum(counts)
    support = [post_graphql(client, '{ getPrototypeSupportEmbeddings(modelName: "trained") { prototype trainingExamples { coordinates ood } } }') for _ in range(2)]
    assert support[0] == support[1] and "errors" not in support[0]
    assert sum(counts) - before == 16 # the support, in the first request


def test_the_numbers_of_a_recording_are_those_of_its_encoder(tmp_path):
    for family in ("wav2vec2", "whisper"):
        arguments, _, reader = encoders.read_encoder(write_encoder(tmp_path / family, family), "sound")
        assert arguments["shape"] == [80000]
        seconds = 1.5 # the last half second is silent, and the rest of the input is no part of the recording
        samples = np.frombuffer(make_sound(0, seconds, 8000, 1)[44:], "<i2").copy()
        samples[8000:] = 0
        (tmp_path / "sound.wav").write_bytes(make_wav(samples, 8000, 1))
        read = media.read_media([(tmp_path / "sound.wav", None, "sound.wav")], "sound", reader, [80000])
        assert read.shape == (1, 80000) and cut_padding(read[0]).tolist() == samples.tolist()

        inputs = reader.processor(samples / np.float32(2**15), sampling_rate=8000, return_tensors="pt")
        with torch.no_grad():
            output = reader.network(**inputs).last_hidden_state
        if family == "whisper": # it reads 2 seconds, of which the recording fills three quarters
            assert output.shape[1] == 100
            output = output[:, :75]
        torch.testing.assert_close(reader.read("sound", read), output.mean(1))


def test_a_recording_longer_than_those_of_the_training_is_read_like_them(client, tmp_path):
    upload_encoder(client, write_encoder(tmp_path, "wav2vec2"))
    train(client, "sound")
    upload(client, "uploadFile", "long.wav", make_sound(0, seconds=4))
    run = post_graphql(client, RUN, files=["long.wav"])["data"]["runInference"]["runId"]
    with wave.open(io.BytesIO(client.get(f"/api/render-sound/inference/{run}/0").data)) as sound:
        assert abs(sound.getnframes() / 8000 - 4) < 0.01


def test_the_frames_of_a_video_lie_at_equal_distances():
    class Uncut:
        def cut(self, picture):
            return torch.tensor(np.array(picture)).permute(2, 0, 1)

    for kind, count in (("mp4", 20), ("avi", 20), ("mp4", 3)):
        frames = media.read_video(io.BytesIO(make_video(0, count, kind)), Uncut(), [8])
        numbers = ((frames.float().mean((1, 2, 3)) - 20) / 10).round() # a file keeps the brightness only roughly
        assert numbers.tolist() == np.linspace(0, count - 1, 8).round().tolist()


def test_a_photo_is_read_upright():
    class Uncut:
        def cut(self, picture):
            return np.array(picture)

    pixels = np.zeros((20, 60, 3), np.uint8)
    pixels[:, :30] = 255
    exif = Image.Exif()
    exif[0x0112] = 6 # the camera was turned: show the picture a quarter turn to the right
    file = io.BytesIO()
    Image.fromarray(pixels).transpose(Image.Transpose.ROTATE_90).save(file, "png", exif=exif)
    np.testing.assert_array_equal(media.read_picture(file, Uncut(), None), pixels)


def test_the_app_shows_what_the_encoder_read(client, tmp_path):
    upload_encoder(client, write_encoder(tmp_path))
    train(client, "video")
    upload(client, "uploadFile", "one.mp4", make_video(0))
    run = post_graphql(client, RUN, files=["one.mp4"])["data"]["runInference"]["runId"]
    for kind, name in (("inference", run), ("support", "trained")):
        middle, all_frames = (Image.open(io.BytesIO(client.get(f"/api/render-image/{kind}/{name}/0{query}").data)) for query in ("", "?frame=all"))
        assert all_frames.size == (4 * 32, 4 * 32)
        levels = [all_frames.getpixel((32 * column + 16, 32 * row + 16))[0] for row in range(4) for column in range(4)]
        assert levels == sorted(set(levels)) and middle.getpixel((16, 16))[0] == levels[8] # the frames get brighter

    write_encoder(tmp_path / "sound", "wav2vec2")
    upload_encoder(client, tmp_path / "sound", "ears")
    train(client, "sound", {f"{'ab'[i % 2]}/{i}.wav": make_sound(i, seconds=1 + i / 10) for i in range(16)}, encoder="ears")
    upload(client, "uploadFile", "one.wav", make_sound(0, seconds=0.5))
    run = post_graphql(client, RUN, files=["one.wav"])["data"]["runInference"]["runId"]
    for kind, name, seconds in (("inference", run, [0.5]), ("support", "trained", [1 + i / 10 for i in range(0, 16, 2)])):
        with wave.open(io.BytesIO(client.get(f"/api/render-sound/{kind}/{name}/0").data)) as sound:
            assert sound.getframerate() == 8000 and sound.getnchannels() == 1
            assert min(abs(sound.getnframes() / 8000 - length) for length in seconds) < 0.01


DESCRIBE = 'query Test($files: [String!]!) { describeMedia(inputType: picture, filenames: $files) { classes { label numExamples } numOtherFiles } }'


@pytest.mark.parametrize("names, classes, others", [
    (["cats/1.png", "dogs/1.png", "dogs/2.JPG"], {"cats": 1, "dogs": 2}, 0),
    (["pets/cats/1.png", "pets/dogs/1.png"], {"cats": 1, "dogs": 1}, 0),
    (["cats/2021/1.png", "cats/2022/1.png", "dogs/2021/1.png"], {"cats": 2, "dogs": 1}, 0),
    (["pets/cats/1.png"], {"cats": 1}, 0),
    (["10/1.png", "9/1.png"], {"9": 1, "10": 1}, 0),
    (["cats/1.png", "cats /2.png", "dogs/1.png"], {"cats": 2, "dogs": 1}, 0),
    (["cats/1.png", "dogs/1.png", "notes.txt", "__MACOSX/cats/._1.png", "dogs/.DS_Store", "dogs/Thumbs.db"], {"cats": 1, "dogs": 1}, 1),
])
def test_the_folders_are_the_classes(client, names, classes, others):
    upload(client, "uploadFile", "data.zip", make_zip({name: b"" for name in names}))
    description = post_graphql(client, DESCRIBE, files=["data.zip"])["data"]["describeMedia"]
    assert [(entry["label"], entry["numExamples"]) for entry in description["classes"]] == list(classes.items())
    assert description["numOtherFiles"] == others


PICTURE = make_picture(0)


@pytest.mark.parametrize("data, message", [
    ({"1.png": PICTURE}, "'data.zip/1.png' has no class"),
    ({"pets/1.png": PICTURE, "pets/cats/1.png": PICTURE}, "'data.zip/pets/1.png' is beside the folders of the classes"),
    ({"cats/1.txt": b"text"}, "'data.zip' has no pictures"),
    ({"cats/1.png": PICTURE, "cats/2.png": PICTURE}, "All the training data has the class cats"),
    ({"cats/1.png": PICTURE, "dogs/1.png": PICTURE[:99]}, "cannot read 'data.zip/dogs/1.png'. It is damaged"),
    ({f"{'ab'[i // 14]}/{i}.png": PICTURE for i in range(16)}, "Add examples to that class"),
])
def test_data_that_cannot_train_is_refused(client, tmp_path, data, message):
    upload_encoder(client, write_encoder(tmp_path))
    argument, refusal = get_refusal(train(client, data=data, model="EquineProtonet"))
    assert argument == "sampleFilenames" and message in refusal


def test_files_of_another_kind_are_refused(client, tmp_path):
    upload_encoder(client, write_encoder(tmp_path))
    upload(client, "uploadFile", "table.csv", b"label,a\n0,1\n1,2\n")
    assert "'table.csv' is no file with pictures" in get_refusal(train(client, files=["table.csv"]))[1]
    upload(client, "uploadFile", "data.zip", b"no zip file")
    assert "'data.zip' is not a readable .zip file" in get_refusal(post_graphql(client, START_TRAINING, type="picture"))[1]
    train(client)
    assert "'table.csv' is no file with pictures" in post_graphql(client, RUN, files=["table.csv"])["errors"][0]["message"]


@pytest.mark.parametrize("modality, content, reason", [
    ("sound", make_sound(0)[:20], "It is damaged"),
    ("sound", make_video(0), "It has no sound"),
    ("video", make_sound(0), "It has no pictures"),
])
def test_media_without_the_content_of_their_kind_are_refused(modality, content, reason, tmp_path):
    (tmp_path / "file").write_bytes(content)
    with pytest.raises(ValueError, match=reason):
        media.read_media([(tmp_path / "file", None, "file")], modality, Reader(None, SimpleNamespace(sampling_rate=8000), 0), [2])


@pytest.mark.parametrize("modality, shape, size", [("picture", [3, 32, 32], 3 * 32 * 32), ("sound", [80000], 160000)])
def test_more_data_than_the_memory_holds_is_refused_before_it_is_read(monkeypatch, tmp_path, modality, shape, size):
    monkeypatch.setattr(media, "MAX_BYTES", 5 * size)
    with pytest.raises(ValueError, match="There are 6 (pictures|recordings), and at most 5 fit"):
        media.read_media([(tmp_path / "absent", None, "absent")] * 6, modality, None, shape)


def test_a_huge_file_in_a_zip_file_is_refused_before_it_is_read(monkeypatch, tmp_path):
    monkeypatch.setattr(media, "MAX_FILE_BYTES", 999)
    (tmp_path / "data.zip").write_bytes(make_zip({"cats/a.png": bytes(1000)}))
    monkeypatch.setattr(zipfile.ZipFile, "open", None)
    with pytest.raises(ValueError, match="cannot read 'data.zip/cats/a.png'. It is larger than .* Cut or shrink it"):
        media.read_media(media.list_media([(tmp_path / "data.zip", "data.zip")], "picture")[0], "picture", None, [3, 32, 32])


@pytest.mark.parametrize("error", [av.error.MemoryError(12, "x"), av.error.PatchWelcomeError(1163346256, "x"), av.error.DecoderNotFoundError(1128613112, "x")])
def test_every_error_of_the_video_library_names_the_file(monkeypatch, tmp_path, error):
    def fail(*args):
        raise error

    monkeypatch.setitem(media.READERS, "video", fail)
    (tmp_path / "a.mp4").write_bytes(b"x")
    with pytest.raises(ValueError, match="cannot read 'a.mp4'. It is damaged"):
        media.read_media([(tmp_path / "a.mp4", None, "a.mp4")], "video", None, [2, 3, 8, 8])


def test_a_small_class_gets_a_smaller_support(client, tmp_path):
    upload_encoder(client, write_encoder(tmp_path))
    data = {f"{'ab'[i // 40]}/{i}.png": make_picture(i // 40 + 2 * i) for i in range(50)}
    assert train(client, data=data, model="EquineProtonet")["data"]["startTraining"]["success"]
    assert {len(rows) for rows in load_model("trained").get_support().values()} == {7} # of 10, 2 are held out and 1 is a query


def test_only_the_newest_runs_stay(monkeypatch):
    for path in Path(SERVER_CONFIG.RUN_FOLDER_PATH).iterdir():
        path.unlink()
    data = utils.SampleDataset(torch.utils.data.TensorDataset(torch.zeros(1000)), [], [])
    utils.save_run(1, data)
    size = Path(utils.get_run_path(1)).stat().st_size
    monkeypatch.setattr(utils, "MAX_RUN_BYTES", 2.5 * size)
    for run in (2, 3):
        os.utime(utils.get_run_path(run - 1), (run, run))
        utils.save_run(run, data)
    assert sorted(os.listdir(SERVER_CONFIG.RUN_FOLDER_PATH)) == ["2_run_data.pt", "3_run_data.pt"]


def test_the_list_says_what_each_encoder_reads(client, tmp_path):
    upload_encoder(client, write_encoder(tmp_path / "eyes"), "eyes")
    upload_encoder(client, write_encoder(tmp_path / "ears", "whisper"), "ears")
    listed = post_graphql(client, "{ encoders { name title inputTypes } }")["data"]["encoders"]
    assert listed[:2] == [{"name": "ears", "title": "ears", "inputTypes": ["sound"]}, {"name": "eyes", "title": "eyes", "inputTypes": ["picture", "video"]}]
    assert [entry["name"] for entry in listed[2:]] == list(encoders.PUBLIC_ENCODERS)


def test_weights_in_the_older_format_are_read_without_running_code(client, tmp_path):
    write_encoder(tmp_path)
    from safetensors.torch import load_file
    torch.save(load_file(tmp_path / "model.safetensors"), tmp_path / "pytorch_model.bin")
    (tmp_path / "model.safetensors").unlink()
    assert upload_encoder(client, tmp_path) is None

    class Code:
        def __reduce__(self):
            return Path.touch, (tmp_path / "ran",)
    torch.save({"weight": Code()}, tmp_path / "pytorch_model.bin")
    assert "The server cannot use this encoder" in upload_encoder(client, tmp_path, "other")
    assert not (tmp_path / "ran").exists()


def lose(name):
    from safetensors.torch import load_file, save_file

    def damage(folder):
        weights = load_file(folder / "model.safetensors")
        del weights[name]
        save_file(weights, folder / "model.safetensors", {"format": "pt"})
    return damage


def write_config(**config):
    return lambda folder: (folder / "config.json").write_text(json.dumps(config))


def test_a_damaged_encoder_for_sound_is_refused_for_its_damage(client, tmp_path):
    lose("encoder.layer_norm.weight")(write_encoder(tmp_path, "whisper"))
    assert "lacks some that it needs, such as layer_norm.weight" in upload_encoder(client, tmp_path)


@pytest.mark.parametrize("damage, message", [
    (lambda folder: (folder / "preprocessor_config.json").unlink(), "has no preprocessor_config.json or video_preprocessor_config.json"),
    (lambda folder: (folder / "model.safetensors").write_bytes(b"x"), "cannot use this encoder"),
    (lose("layernorm.weight"), "lacks some that it needs, such as layernorm.weight"),
    (write_config(model_type="unknown"), "cannot use this encoder"),
    (write_config(model_type="bert", **TEXT), "cannot use this encoder"),
    (write_config(model_type="new", auto_map={"AutoModel": "code.Model", "AutoConfig": "code.Config"}), "cannot use this encoder"),
    (lambda folder: (folder / "code.py").write_text("raise SystemExit('ran code of the encoder')"), "'code.py' is no file of an encoder"),
])
def test_an_upload_that_cannot_be_used_is_refused_and_leaves_nothing(client, tmp_path, damage, message):
    damage(write_encoder(tmp_path))
    assert message in upload_encoder(client, tmp_path)
    assert os.listdir(SERVER_CONFIG.ENCODER_FOLDER_PATH) == []


def test_a_network_that_hides_random_parts_is_refused(client, tmp_path):
    AutoModel.from_config(AutoConfig.for_model("vit_mae", decoder_hidden_size=16, decoder_num_attention_heads=2, decoder_num_hidden_layers=1, **VISION)).save_pretrained(tmp_path)
    (tmp_path / "preprocessor_config.json").write_text(json.dumps(PICTURES))
    assert "other numbers when it reads the same input again" in upload_encoder(client, tmp_path)


@pytest.mark.parametrize("sizes", [{"hidden_size": 16384, "num_hidden_layers": 80}, {"num_hidden_layers": 10**8}])
def test_a_config_for_a_larger_network_than_the_weights_is_refused_before_it_takes_memory(client, tmp_path, sizes):
    write_encoder(tmp_path)
    config = json.loads((tmp_path / "config.json").read_text())
    (tmp_path / "config.json").write_text(json.dumps({**config, **sizes}))
    assert "config.json describes a network with more weights than the file of weights holds" in upload_encoder(client, tmp_path)


def test_a_full_disk_is_not_called_a_taken_name(client, tmp_path, monkeypatch):
    def fail(*paths):
        raise OSError(28, "No space left on device")

    monkeypatch.setattr(os, "rename", fail)
    assert "No space left on device" in upload_encoder(client, write_encoder(tmp_path))


@pytest.mark.parametrize("steps", [
    {"size": {"height": 100000, "width": 32}}, {"size": {"shortest_edge": 100000}}, {"size": 100000}, {"do_center_crop": True, "crop_size": 100000},
])
def test_an_encoder_of_huge_pictures_is_refused_before_it_takes_memory(client, tmp_path, monkeypatch, steps):
    monkeypatch.setattr(Reader, "process", None)
    write_encoder(tmp_path)
    path = tmp_path / "preprocessor_config.json"
    path.write_text(json.dumps({**json.loads(path.read_text()), **steps}))
    assert "preprocessor_config.json has a size of 100,000, and the server allows at most 1,024" in upload_encoder(client, tmp_path)


def test_two_uploads_of_one_name_at_once_keep_the_first(client, tmp_path, monkeypatch):
    write_encoder(tmp_path)
    read = encoders.read_processor

    def read_while_another_upload_ends(folder):
        monkeypatch.setattr(encoders, "read_processor", read)
        assert upload_encoder(client, tmp_path) is None
        return read(folder)

    monkeypatch.setattr(encoders, "read_processor", read_while_another_upload_ends)
    assert "already has an encoder with the name 'mine'" in upload_encoder(client, tmp_path)
    assert os.listdir(SERVER_CONFIG.ENCODER_FOLDER_PATH) == ["mine"]


def test_the_outputs_that_an_opened_model_keeps_are_limited(monkeypatch, tmp_path):
    arguments, weights, reader = encoders.read_encoder(write_encoder(tmp_path), "picture")
    network = architectures.TransformersEncoder(**arguments, emb_out_dim=3)
    network.readers.append(reader)
    network.known = {}
    monkeypatch.setattr(architectures, "MAX_KNOWN", 4)
    pictures = torch.randint(0, 256, (10, 3, 32, 32), dtype=torch.uint8)
    for first in range(0, 10, 3):
        torch.testing.assert_close(network(pictures[first:first + 3]), network.head(network.encode(pictures[first:first + 3])))
        assert len(network.known) <= 4 + 3


@pytest.mark.parametrize("name, message", [("", "needs a name"), (".hidden", "needs a name"), ("a/b", "is not a file name"), ("taken", "already has an encoder")])
def test_an_encoder_needs_a_name_of_its_own(client, tmp_path, name, message):
    write_encoder(tmp_path)
    upload_encoder(client, tmp_path, "taken")
    assert message in upload_encoder(client, tmp_path, name)


@pytest.mark.parametrize("encoder, message", [("other", "'other' is not on the server"), (None, "Choose an encoder")])
def test_a_training_without_a_known_encoder_is_refused(client, encoder, message):
    argument, refusal = get_refusal(train(client, encoder=encoder))
    assert argument == "encoder" and message in refusal


def test_an_encoder_for_other_data_is_refused(client, tmp_path):
    upload_encoder(client, write_encoder(tmp_path))
    argument, refusal = get_refusal(train(client, "sound"))
    assert argument == "encoder" and "This encoder reads pictures or videos, and the data is sound" in refusal


def test_a_public_encoder_is_downloaded_in_one_version_without_a_token(client, monkeypatch, tmp_path):
    asked = {}
    write_encoder(tmp_path)
    monkeypatch.setattr(encoders, "snapshot_download", lambda name, **options: asked.update(options, name=name) or str(tmp_path))
    assert train(client, encoder="facebook/dinov2-small")["data"]["startTraining"]["success"]
    assert asked["name"] == "facebook/dinov2-small" and len(asked["revision"]) == 40 and asked["token"] is False


def test_a_failed_download_says_what_to_do(client, monkeypatch, tmp_path):
    monkeypatch.setattr("huggingface_hub.constants.HF_HUB_OFFLINE", True)
    monkeypatch.setattr("huggingface_hub.constants.HF_HUB_CACHE", str(tmp_path))
    argument, refusal = get_refusal(train(client, encoder="facebook/dinov2-small"))
    assert argument == "encoder" and "could not download DINOv2 small" in refusal and "upload them here" in refusal
