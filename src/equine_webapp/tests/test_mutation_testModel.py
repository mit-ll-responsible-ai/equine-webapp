# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
"""Tests of models on tables. Those of models on pictures are in test_media.py."""
import os

import equine as eq
import pytest
import torch

from equine_webapp import utils
from equine_webapp.graphql import mutation_resolvers
from equine_webapp.tests.utils import RUN_INFERENCE, TEST_MODEL, assert_test_matches_inference, make_blobs, post_graphql, upload, upload_dataset
from equine_webapp.utils import SERVER_CONFIG, get_sample_from_data_index

START_TRAINING = """
    mutation Test($type: String!) {
      startTraining(replace: true, newModelName: "tested", trainModelType: $type, sampleFilenames: ["blobs.pt"], hiddenSizes: [], episodes: 50, supportSize: 10) { success }
    }
"""
LABELS = [3, 1, 2]


@pytest.fixture(params=["EquineProtonet", "EquineGP"])
def model_name(client, monkeypatch, request):
    monkeypatch.setattr(mutation_resolvers, "run_in_training_process", lambda function, *args: function(*args))
    upload_dataset(client, "blobs.pt", *make_blobs(LABELS, [40, 40, 40]))
    assert post_graphql(client, START_TRAINING, type=request.param)["data"]["startTraining"]["success"]
    return "tested.eq"


def write_csv(X, labels):
    rows = [",".join(map(str, [*row, label])) for row, label in zip(X.tolist(), labels)]
    return "\n".join(["a,b,c,label", *rows]).encode()


def check_test(client, model_name, X, labels):
    """Test a model on two files, and compare the answer with that of runInference about the same examples."""
    upload(client, "uploadFile", "first.csv", write_csv(X[:5], labels[:5]))
    upload_dataset(client, "second.pt", X[5:], torch.tensor(labels[5:]))
    response = post_graphql(client, TEST_MODEL, modelName=model_name, filenames=["first.csv", "second.pt"])
    assert "errors" not in response

    upload_dataset(client, "unlabeled.pt", X)
    samples = post_graphql(client, RUN_INFERENCE, modelName=model_name, sampleFilenames=["unlabeled.pt"])["data"]["runInference"]["samples"]
    result = response["data"]["testModel"]
    assert_test_matches_inference(result, samples, list(map(str, labels)), ["1", "2", "3"], ["first.csv"] * 5 + ["second.pt"] * (len(X) - 5))
    return result


def test_a_test_counts_the_answers_of_the_model(client, model_name):
    X, Y = make_blobs(LABELS, [9, 6, 12])
    labels = Y.tolist()
    labels[0], labels[10], labels[11] = 1, 2, 3 # the model does not agree with these
    result = check_test(client, model_name, X, labels)

    shown = post_graphql(client, "query Test($runId: Int!) { renderInferenceFeatureData(runId: $runId, modelName: \"tested\", dataIndex: 7) { featureData } }", runId=result["runId"])
    assert shown["data"]["renderInferenceFeatureData"]["featureData"] == pytest.approx(X[7].tolist())


def test_a_test_needs_no_examples_of_some_classes(client, model_name):
    X, Y = make_blobs(LABELS, [9, 6, 12])
    kept = Y != 2
    labels = Y[kept].tolist()
    result = check_test(client, model_name, torch.cat([X[kept], X[~kept][:1]]), labels + [1]) # the last one looks like class 2
    assert result["confusionMatrix"][0][1] == 1 and result["confusionMatrix"][1] == [0, 0, 0]


def test_two_runs_in_one_second_keep_their_own_data(client, model_name, monkeypatch):
    monkeypatch.setattr(utils, "last_run_id", 0)
    monkeypatch.setattr("time.time", lambda: 1_000_000_000)
    X, Y = make_blobs(LABELS, [1, 1, 1])
    runs = []
    for i in range(3):
        upload(client, "uploadFile", "one.csv", write_csv(X[i:i + 1], Y[i:i + 1].tolist()))
        runs.append(post_graphql(client, TEST_MODEL, modelName=model_name, filenames=["one.csv"])["data"]["testModel"]["runId"])
    assert len(set(runs)) == 3
    for i, run in enumerate(runs):
        torch.testing.assert_close(get_sample_from_data_index(run, 0)[0].float(), X[i])


def test_a_model_whose_classes_have_names_is_tested(client):
    X, Y = make_blobs([0, 1, 2], [40, 40, 40])
    model = eq.EquineProtonet(eq.MLP(3, [], 3), 3, label_names=["bee", "ant", "cow"])
    model.train_model(torch.utils.data.TensorDataset(X, Y), num_episodes=50, support_size=10)
    model.save(os.path.join(SERVER_CONFIG.MODEL_FOLDER_PATH, "named.eq"))
    upload(client, "uploadFile", "names.csv", write_csv(X[::10], [["bee", "ant", "cow"][label] for label in Y[::10].tolist()]))
    result = post_graphql(client, TEST_MODEL, modelName="named.eq", filenames=["names.csv"])["data"]["testModel"]
    assert [entry["label"] for entry in result["numTestExamples"]] == ["bee", "ant", "cow"]
    assert result["confusionMatrix"] == [[4, 0, 0], [0, 4, 0], [0, 0, 4]]


@pytest.mark.parametrize("filename, content, message", [
    ("data.csv", b"a,b,c,label\n1,2,3,cat\n", "classes that the model does not know, such as cat. It knows 1, 2, 3."),
    ("data.csv", b"a,b,c,label\n1,2,3,1\n1,2,3,7\n1,2,3,0\n", "classes that the model does not know, such as 0, 7. It knows 1, 2, 3."),
    ("data.csv", b"a,b,c\n1,2,3\n", "'data.csv' has no 'label' column"),
    ("data.csv", b"a,b,c,label\n1,2,3,1.5\n", "The labels must be whole numbers"),
    ("data.csv", b"a,b,label\n1,2,1\n", "this model's examples have shape (3,)"),
    ("data.txt", b"1", "'data.txt' has unsupported file type '.txt'"),
])
def test_files_that_cannot_test_the_model_are_refused(client, model_name, filename, content, message):
    upload(client, "uploadFile", filename, content)
    error, = post_graphql(client, TEST_MODEL, modelName=model_name, filenames=[filename])["errors"]
    assert message in error["message"]


def test_a_test_needs_a_file(client, model_name):
    error, = post_graphql(client, TEST_MODEL, modelName=model_name, filenames=[])["errors"]
    assert "Select at least one" in error["message"]
