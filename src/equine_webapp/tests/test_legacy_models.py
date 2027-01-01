# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
import os
import subprocess
import sys

import pytest
import torch

from equine_webapp.tests.utils import post_graphql, upload
from equine_webapp.utils import SERVER_CONFIG

# Models trained by EQUINE 0.1.8 as the server trained them, on labels 0, 1 and 2, around a .jit
# file of a torch.nn.Sequential with layers of 2, 8 and 4 features. The EquineGP has 16 random
# features instead of 1024. converted holds the same files after the README's conversion.
LEGACY_MODELS = os.path.join(os.path.dirname(__file__), "legacy_models")
RECIPE = '{"builder": "webapp.sequential_mlp", "kwargs": {"sizes": [2, 8, 4]}}'

RUN_INFERENCE = """
    mutation Test($modelName: String!) {
      runInference(modelName: $modelName, sampleFilenames: ["corners.csv"]) {
        samples { labels { label confidence } }
      }
    }
"""


def read(*path):
    with open(os.path.join(LEGACY_MODELS, *path), "rb") as file:
        return file.read()


def store_model(name, content):
    """Write a file where an earlier version of the server left its models."""
    with open(os.path.join(SERVER_CONFIG.MODEL_FOLDER_PATH, name), "wb") as file:
        file.write(content)


def assert_model_is_accepted(client, name, content):
    """Upload a model and predict one example at the center of each class it was trained on."""
    assert upload(client, "uploadFile", "corners.csv", b"0,1\n3,0\n0,3\n-3,-3\n")["data"]["uploadFile"]["success"]
    assert upload(client, "uploadModel", name, content, "replace: true")["data"]["uploadModel"]["success"]
    samples = post_graphql(client, RUN_INFERENCE, modelName=name)["data"]["runInference"]["samples"]
    predicted = [max(sample["labels"], key=lambda label: label["confidence"])["label"] for sample in samples]
    assert predicted == ["0", "1", "2"]


@pytest.mark.parametrize("name", ["protonet_0_1_8.eq", "gp_0_1_8.eq"])
def test_a_model_from_equine_0_1_is_accepted_once_converted(client, name):
    store_model(name, read(name))

    message = post_graphql(client, RUN_INFERENCE, modelName=name)["errors"][0]["message"]
    assert message.startswith(f"Model file '{name}' was saved by EQUINE 0.1 and must be converted once.")
    assert "#converting-models-from-equine-01" in message
    assert SERVER_CONFIG.OUTPUT_FOLDER not in message

    assert_model_is_accepted(client, name, read("converted", name))


@pytest.mark.skipif(not hasattr(torch.jit, "load"), reason="torch 2.16 removed TorchScript")
@pytest.mark.parametrize("name", ["protonet_0_1_8.eq", "gp_0_1_8.eq"])
def test_the_conversion_of_the_readme(client, tmp_path, name):
    model = tmp_path / name
    model.write_bytes(read(name))
    subprocess.run(
        [sys.executable, "-m", "equine.upgrade", model, "--import", "equine_webapp.architectures", "--recipe", RECIPE],
        check=True,
    )
    assert_model_is_accepted(client, name, model.read_bytes())


def test_a_file_that_is_no_model_is_named_without_its_path(client):
    store_model("text.eq", b"not a model")

    message = post_graphql(client, RUN_INFERENCE, modelName="text.eq")["errors"][0]["message"]
    assert "'text.eq' is not an EQUINE model file" in message
    assert SERVER_CONFIG.OUTPUT_FOLDER not in message
