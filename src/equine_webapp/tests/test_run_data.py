# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
import io
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
import torch

from equine_webapp.tests.train_model_for_testing import TEST_MODEL_CONFIG
from equine_webapp.tests.utils import post_graphql, upload
from equine_webapp.utils import combine_data_files, get_sample_from_data_index

RUN_INFERENCE = """
    mutation Test($modelName: String!, $sampleFilenames: [String]!) {
      runInference(modelName: $modelName, sampleFilenames: $sampleFilenames) {
        runId
        samples { inputData { file dataIndex } }
      }
    }
"""


def saved(value):
    content = io.BytesIO()
    torch.save(value, content)
    return content.getvalue()


def test_requests_read_the_data_of_a_run_at_the_same_time(client):
    X = torch.arange(6.0).reshape(3, 2)
    dataset = saved(torch.utils.data.TensorDataset(X[:2], torch.arange(2)))
    assert upload(client, "uploadFile", "dataset.pt", dataset)["data"]["uploadFile"]["success"]
    assert upload(client, "uploadFile", "table.csv", b"a,b\n4,5\n")["data"]["uploadFile"]["success"]

    run = post_graphql(
        client, RUN_INFERENCE, modelName=TEST_MODEL_CONFIG["model_name"], sampleFilenames=["dataset.pt", "table.csv"]
    )["data"]["runInference"]
    assert [sample["inputData"] for sample in run["samples"]] == [
        {"file": "dataset.pt", "dataIndex": 0},
        {"file": "dataset.pt", "dataIndex": 1},
        {"file": "table.csv", "dataIndex": 2},
    ]

    with ThreadPoolExecutor(8) as pool:
        samples = pool.map(lambda i: get_sample_from_data_index(run["runId"], i % 3)[0], range(300))
        assert all(torch.equal(sample, X[i % 3].to(sample.dtype)) for i, sample in enumerate(samples))


@pytest.mark.parametrize("filename, content, reason", [
    ("bad.csv", b"", "is not a readable .csv file"),
    ("bad.csv", b"0,1\n1,2\n1,2,3,4\n", "is not a readable .csv file"),
    ("bad.csv", b"0,1\n", "has no rows below its headings"),
    ("bad.csv", b"0,color\n1,red\n", "has columns that are not numbers: color"),
    ("bad.csv", b"0,1\n1,\n", "has missing or infinite values"),
    ("bad.pt", saved(Path("a")), "holds more than tensors, or is not a complete file from torch.save"),
    ("bad.pt", saved(torch.ones(2, 2))[:200], "holds more than tensors, or is not a complete file from torch.save"),
    ("bad.pt", saved(torch.ones(100, 100))[:-50], "holds more than tensors, or is not a complete file from torch.save"),
    ("bad.pt", saved({"X": torch.ones(2, 2)}), "has unsupported data type dict"),
    ("bad.pt", saved(torch.tensor(5.0)), "has shape ()"),
    ("bad.pt", saved(torch.ones(2)), "has shape (2,)"),
    ("bad.pt", saved(torch.ones(2, 2).to_sparse()), "has a sparse or meta tensor"),
    ("bad.pt", saved(torch.empty(2, 2, device="meta")), "has a sparse or meta tensor"),
    ("bad.pt", saved(torch.ones(0, 2)), "has no examples"),
    ("bad.txt", b"text", "has unsupported file type '.txt'"),
])
def test_unusable_data_files_are_explained(client, filename, content, reason):
    upload(client, "uploadFile", filename, content)
    response = post_graphql(
        client, RUN_INFERENCE, modelName=TEST_MODEL_CONFIG["model_name"], sampleFilenames=[filename]
    )
    message = response["errors"][0]["message"]
    assert message.startswith(f"Data file '{filename}'")
    assert reason in message


def test_training_files_are_joined_with_their_labels(client):
    upload(client, "uploadFile", "train.csv", b"a,b,labels\n1,2,7\n3,4,8\n")
    upload(client, "uploadFile", "train.pt", saved(torch.utils.data.TensorDataset(torch.ones(1, 2), torch.tensor([9]))))

    upload(client, "uploadFile", "names.csv", b"a,b,label\n5,6,cat\n")

    samples, labels = combine_data_files(["train.csv", "train.pt", "names.csv"], is_train=True)
    assert samples.dataset.tensors[0].tolist() == [[1, 2], [3, 4], [1, 1], [5, 6]]
    assert labels == ["7", "8", "9", "cat"]


def test_a_training_file_without_features_is_refused(client):
    upload(client, "uploadFile", "bad.csv", b"labels\n1\n2\n")
    with pytest.raises(ValueError, match="Data file 'bad.csv' has no features"):
        combine_data_files(["bad.csv"], is_train=True)


def test_a_missing_run_is_explained(client):
    with pytest.raises(ValueError, match="The data of run 7 is not on the server. Analyze the data files again."):
        get_sample_from_data_index(7, 0)
