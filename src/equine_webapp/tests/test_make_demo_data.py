# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
import base64
import io
import json
import logging
import re
import runpy
import sys
from pathlib import Path

import equine as eq
import pytest
import torch
from torchvision.transforms import PILToTensor
from PIL import Image

from equine_webapp.flask_server import app
from equine_webapp.graphql.query_resolvers import resolve_dimensionality_reduction
from equine_webapp.tests.utils import make_blobs
from equine_webapp.utils import SERVER_CONFIG

ROOT = Path(__file__).parents[3]
main = runpy.run_path(str(ROOT / "make_demo_data.py"))["main"]
CLIENT_FIXTURE = ROOT / "client/components/Dashboard/Demo/__tests__/demo-file.json"
SMALL_MODEL = Path(__file__).parent / "legacy_models/converted/protonet_0_1_8.eq"


@eq.embedding_architecture("webapp_tests.image_embedding")
class ImageEmbedding(torch.nn.Sequential):
    def __init__(self):
        super().__init__(torch.nn.Flatten(), torch.nn.Linear(16, 3))


@pytest.fixture(autouse=True)
def run_as_a_script(monkeypatch):
    """Start with the server's own way to answer errors, and restore what the command changes."""
    monkeypatch.setitem(app.config, "TESTING", False)
    for name in ("MODEL_FOLDER_PATH", "UPLOAD_FOLDER_PATH", "RUN_FOLDER_PATH"):
        monkeypatch.setattr(SERVER_CONFIG, name, getattr(SERVER_CONFIG, name))
    yield
    logging.disable(logging.NOTSET)


def save_model(path, model_type, embedding, X, Y, support_size=7):
    dataset = torch.utils.data.TensorDataset(X, Y)
    if model_type == "EquineProtonet":
        model = eq.EquineProtonet(embedding, 3, label_names=["cat", "dog", "owl"])
        model.train_model(dataset, num_episodes=5, support_size=support_size, way=3)
    else:
        model = eq.EquineGP(embedding, 3, 3, label_names=["cat", "dog", "owl"])
        optimizer = torch.optim.SGD(model.parameters(), lr=0.001)
        model.train_model(dataset, loss_fn=torch.nn.CrossEntropyLoss(), opt=optimizer, num_epochs=2, vis_support=True, support_size=support_size)
    model.save(path)


@pytest.mark.parametrize("model_type, support_size", [("EquineProtonet", 2), ("EquineProtonet", 7), ("EquineGP", 1), ("EquineGP", 7)])
@pytest.mark.parametrize("kind", ["table", "images"])
def test_a_demo_file_holds_what_the_page_shows(tmp_path, model_type, support_size, kind):
    X, Y = make_blobs([0, 1, 2], [40, 40, 40])
    if kind == "images":
        X = (X.repeat(1, 6)[:, :16].reshape(-1, 1, 4, 4) * 10 + 60).clamp(0, 255).round()
    samples = X[::20]
    model_file, sample_file, output = tmp_path / "my model #1.eq", tmp_path / "samples.pt", tmp_path / "new" / "demo.json"
    save_model(model_file, model_type, eq.MLP(3, [8], 3) if kind == "table" else ImageEmbedding(), X, Y, support_size)
    torch.save(samples, sample_file)

    main([str(model_file), str(sample_file), "--name", "Pets", "--description", "Three animals.", "--output", str(output)])

    demo = json.loads(output.read_text())
    assert (demo["name"], demo["description"], demo["modelType"]) == ("Pets", "Three animals.", model_type)
    assert [entry["label"] for entry in demo["classes"]] == ["cat", "dog", "owl"]
    assert [len(entry["trainingExamples"]) for entry in demo["classes"]] == [support_size] * 3
    assert len(demo["samples"]) == len(demo["plots"]) == len(samples)

    model = eq.load_equine_model(model_file)
    predicted, support = model.predict(samples), list(model.get_support().values())
    embedded = [torch.vstack([prototype, model.predict(examples).embeddings]) for prototype, examples in zip(model.get_prototypes(), support)]
    for i, (sample, plots) in enumerate(zip(demo["samples"], demo["plots"])):
        assert sample["classProbabilities"] == pytest.approx(dict(zip(["cat", "dog", "owl"], predicted.classes[i].tolist())))
        assert [sample["ood"], *sample["coordinates"]] == pytest.approx([predicted.ood_scores[i].item(), *predicted.embeddings[i].tolist()])
        likeliest = predicted.classes[i].argsort(descending=True)
        for count, plot in zip((1, 2), plots, strict=True):
            vectors = torch.vstack([*(embedded[index] for index in likeliest[:count]), predicted.embeddings[i]])
            expected = resolve_dimensionality_reduction(None, None, "gp_radial" if model_type == "EquineGP" else "pca", vectors.tolist(), n_neighbors=5)
            assert torch.allclose(torch.tensor(plot.pop("embeddings")), torch.tensor(expected.pop("embeddings"), dtype=torch.float32), atol=1e-3)
            assert plot == {metric: pytest.approx(value, abs=1e-3) for metric, value in expected.items()}

    if kind == "table":
        inputs = [torch.tensor(entry["featureData"]) for entry in demo["sampleInputs"] + demo["supportInputs"]]
        assert all(entry["columnHeaders"] == ["0", "1", "2"] for entry in demo["sampleInputs"])
    else:
        images = [entry.removeprefix("data:image/png;base64,") for entry in demo["sampleInputs"] + demo["supportInputs"]]
        inputs = [PILToTensor()(Image.open(io.BytesIO(base64.b64decode(image)))).float() for image in images]
    assert torch.allclose(torch.stack(inputs), torch.cat([samples, *support]))


def test_the_page_is_tested_with_a_file_that_the_command_still_writes(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(tmp_path)
    (tmp_path / "my_architectures.py").touch()
    (tmp_path / "samples.csv").write_text("a,b\n-3,-3.3\n1.4,1.5\n0.1,-0.2\n")
    (tmp_path / "graphql").symlink_to(ROOT / "client/graphql")
    monkeypatch.setitem(main.__globals__, "CLIENT_FOLDER", tmp_path)
    main([str(SMALL_MODEL), str(tmp_path / "samples.csv"), "--name", "Corners", "--description", "Three corners.", "--import", "my_architectures"])

    assert sys.modules.pop("my_architectures")
    output = tmp_path / "demo-data/protonet_0_1_8.json"
    number = r"-?\d+(?:\.\d+)?(?:e-?\d+)?"
    texts = [file.read_text() for file in (output, CLIENT_FIXTURE)]
    message = f"The command writes other files than before. Copy {output} to {CLIENT_FIXTURE} and run the client tests."
    assert re.sub(number, "", texts[0]) == re.sub(number, "", texts[1]), message
    assert torch.allclose(*(torch.tensor([float(value) for value in re.findall(number, text)]) for text in texts), atol=1e-3), message


def test_a_failed_write_keeps_the_file_before_it(tmp_path, monkeypatch):
    def fail(*_):
        raise OSError(28, "No space left on device")
    monkeypatch.setattr("os.replace", fail)
    (tmp_path / "samples.csv").write_text("a,b\n1,2\n")
    output = tmp_path / "demo.json"
    output.write_text("before")
    with pytest.raises(SystemExit, match="demo.json: No space left on device. Check the path and the free space."):
        main([str(SMALL_MODEL), str(tmp_path / "samples.csv"), "--name", "Corners", "--description", "One corner.", "--output", str(output)])
    assert output.read_text() == "before"
    assert {file.name for file in tmp_path.iterdir()} == {"samples.csv", "demo.json"}


@pytest.mark.parametrize("model_name, other_arguments, message", [
    ("missing.eq", ["samples.csv"], "missing.eq: No such file or directory. Check the path and the free space."),
    ("samples.csv", ["samples.csv"], "'samples.csv' is not a model file. Give the model first, a file whose name ends in .eq."),
    ("broken.eq", ["samples.csv"], "'broken.eq' is not an EQUINE model file"),
    ("model.eq", ["words.csv"], "Data file 'words.csv' has columns that are not numbers: c. Remove them"),
    ("model.eq", ["samples.csv", "other/samples.csv"], "Two files are named 'samples.csv'. Rename one of them."),
    ("images.eq", ["channels.pt"], "Save them with the shape (samples, channels, height, width) and at most 4 channels."),
    ("model.eq", ["samples.csv", "--name", " "], "--name or --description is empty. Give both some text."),
    ("model.eq", ["samples.csv", "--description", ""], "--name or --description is empty. Give both some text."),
    ("model.eq", ["samples.csv", "--import", "no_module"], "No module named 'no_module'. Put the module of --import beside make_demo_data.py or on the PYTHONPATH."),
])
def test_a_file_that_cannot_be_used_is_explained(tmp_path, monkeypatch, model_name, other_arguments, message):
    monkeypatch.chdir(tmp_path)
    X, Y = make_blobs([0, 1, 2], [40, 40, 40])
    save_model("model.eq", "EquineProtonet", eq.MLP(3, [8], 3), X, Y)
    images = X.repeat(1, 6)[:, :16].reshape(-1, 8, 1, 2)
    save_model("images.eq", "EquineProtonet", ImageEmbedding(), images, Y)
    torch.save(images[:2], "channels.pt")
    Path("broken.eq").write_text("not a model")
    Path("other").mkdir()
    for name in ("samples.csv", "other/samples.csv"):
        Path(name).write_text("a,b,c\n1,2,3\n")
    Path("words.csv").write_text("a,b,c\n1,2,three\n")

    with pytest.raises(SystemExit) as error:
        main(["--name", "Pets", "--description", "Three animals.", "--output", "demo.json", model_name, *other_arguments])
    assert message in str(error.value)
    assert not Path("demo.json").exists()
