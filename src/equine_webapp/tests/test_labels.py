# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
import os

import equine as eq
import pytest
import torch

from equine_webapp.tests.utils import (
    assert_labels_are_consistent, get_summary, make_blobs, post_graphql, upload_dataset
)
from equine_webapp.utils import SERVER_CONFIG

RUN_INFERENCE = """
    mutation Test($modelName: String!, $sampleFilenames: [String]!) {
      runInference(modelName: $modelName, sampleFilenames: $sampleFilenames) {
        samples { labels { label confidence } }
      }
    }
"""


def save_protonet(name, label_names):
    X, Y = make_blobs([5, 1, 3], [40, 50, 60])
    model = eq.EquineProtonet(eq.MLP(3, [], 3), 3, label_names=label_names)
    model.train_model(torch.utils.data.TensorDataset(X, Y), num_episodes=100, support_size=10)
    model.save(os.path.join(SERVER_CONFIG.MODEL_FOLDER_PATH, name))
    return model, X, Y


@pytest.mark.parametrize("label_names", [None, ["one", "three", "five"]])
def test_a_protonet_with_labels_1_3_5(client, label_names):
    _, X, Y = save_protonet("labels_1_3_5.eq", label_names)
    names = dict(zip([1, 3, 5], label_names or ["1", "3", "5"]))

    true_names = [names[label] for label in Y.tolist()]
    assert assert_labels_are_consistent(client, "labels_1_3_5.eq", X, true_names) == list(names.values())

    summary = get_summary(client, "labels_1_3_5.eq")
    assert summary["modelType"] == "EquineProtonet"
    # a fifth of the examples calibrates the model
    assert summary["numTrainExamples"] == [
        {"label": names[1], "numExamples": 40},
        {"label": names[3], "numExamples": 48},
        {"label": names[5], "numExamples": 32},
    ]


def test_a_gp_with_support_of_different_sizes(client):
    X, Y = make_blobs([0, 1, 2], [40, 5, 60])
    model = eq.EquineGP(eq.MLP(3, [], 3), 3, 3)
    model.train_model(
        torch.utils.data.TensorDataset(X, Y),
        torch.nn.CrossEntropyLoss(),
        torch.optim.Adam(model.parameters(), lr=0.01),
        num_epochs=30,
        vis_support=True,
        support_size=10,
    )
    model.save(os.path.join(SERVER_CONFIG.MODEL_FOLDER_PATH, "small_class.eq"))

    true_names = [str(label) for label in Y.tolist()]
    assert assert_labels_are_consistent(client, "small_class.eq", X, true_names) == ["0", "1", "2"]


def test_a_gp_without_support(client):
    X, Y = make_blobs([0, 1, 2], [40, 40, 40])
    model = eq.EquineGP(eq.MLP(3, [], 3), 3, 3, label_names=["a", "b", "c"])
    model.train_model(
        torch.utils.data.TensorDataset(X, Y),
        torch.nn.CrossEntropyLoss(),
        torch.optim.Adam(model.parameters()),
        num_epochs=1,
    )
    model.save(os.path.join(SERVER_CONFIG.MODEL_FOLDER_PATH, "no_support.eq"))
    upload_dataset(client, "blobs.pt", X[:1])

    samples = post_graphql(client, RUN_INFERENCE, modelName="no_support.eq", sampleFilenames=["blobs.pt"])
    assert [label["label"] for label in samples["data"]["runInference"]["samples"][0]["labels"]] == ["a", "b", "c"]
    summary = get_summary(client, "no_support.eq")
    assert summary["numTrainExamples"] == [{"label": name, "numExamples": 40} for name in ("a", "b", "c")]
