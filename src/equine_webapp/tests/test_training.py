# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
import itertools
import os
import warnings
from concurrent.futures import ThreadPoolExecutor, wait
from pathlib import Path
from unittest.mock import patch

import equine as eq
import pandas as pd
import pytest
import torch

from equine_webapp.graphql import mutation_resolvers
from equine_webapp.graphql.mutation_resolvers import explain_warning
from equine_webapp.tests.utils import (
    RUN_INFERENCE, TEST_MODEL, assert_labels_are_consistent, assert_most_are_right, get_summary, make_blobs, post_graphql, upload, upload_dataset
)
from equine_webapp.utils import SERVER_CONFIG, combine_data_files, index_classes, load_model, name_labels

SMALL_MODEL = Path(__file__).parent / "legacy_models/converted/protonet_0_1_8.eq"
START_TRAINING = """
    mutation Test(
      $newModelName: String!, $trainModelType: String!, $sampleFilenames: [String!]!, $episodes: Int,
      $hiddenSizes: [Int!]! = [16], $activation: String!, $embOutDim: Int! = 0, $supportSize: Int, $replace: Boolean! = true
    ) {
      startTraining(
        newModelName: $newModelName, trainModelType: $trainModelType, sampleFilenames: $sampleFilenames,
        episodes: $episodes, hiddenSizes: $hiddenSizes, activation: $activation, embOutDim: $embOutDim,
        supportSize: $supportSize, replace: $replace
      ) { success warnings }
    }
"""


SAMPLE_FEATURES = """
    query Test($runId: Int!, $dataIndex: Int!) {
      renderInferenceFeatureData(runId: $runId, modelName: "trained", dataIndex: $dataIndex) { columnHeaders featureData }
    }
"""


@pytest.fixture(autouse=True)
def train_in_this_process(monkeypatch):
    """Start no process for a training: it follows the seed of the test and runs what the test patches."""
    monkeypatch.setattr(mutation_resolvers, "run_in_training_process", lambda function, *args: function(*args))


def upload_training_data(client, filename, X, Y, heading="label"):
    if filename.endswith(".pt"):
        upload_dataset(client, filename, X, Y)
    else:
        content = pd.DataFrame(X.numpy()).assign(**{heading: Y.numpy()}).to_csv(index=False).encode()
        assert upload(client, "uploadFile", filename, content)["data"]["uploadFile"]["success"]


def start_training(client, model_type, filename, **variables):
    return post_graphql(client, START_TRAINING, **{
        "newModelName": "trained",
        "trainModelType": model_type,
        "sampleFilenames": [filename],
        "episodes": 100,
        "activation": "relu",
        **variables,
    })


def get_error(client, model_type, filename, **variables):
    return start_training(client, model_type, filename, **variables)["errors"][0]


def refusal(client, model_type, filename, **variables):
    return get_error(client, model_type, filename, **variables)["message"]


@pytest.mark.parametrize("model_type", ["EquineProtonet", "EquineGP"])
@pytest.mark.parametrize("labels, filename", [([1, 2, 3], "train.csv"), ([0, 2, 5], "train.pt")])
def test_a_trained_model_answers_with_the_labels_of_the_data(client, model_type, labels, filename):
    X, Y = make_blobs(labels, [100, 100, 100])
    upload_training_data(client, filename, X, Y)
    assert start_training(client, model_type, filename)["data"]["startTraining"]["success"]

    names = [str(label) for label in labels]
    true_names = [str(label) for label in Y.tolist()]
    assert assert_labels_are_consistent(client, "trained.eq", X, true_names) == names

    summary = get_summary(client, "trained.eq")
    assert summary["modelType"] == model_type
    num_examples = 80 if model_type == "EquineProtonet" else 100 # an EquineProtonet calibrates on the rest
    assert summary["numTrainExamples"] == [{"label": name, "numExamples": num_examples} for name in names]


@pytest.mark.parametrize("model_type", ["EquineProtonet", "EquineGP"])
def test_whole_number_features_train(client, model_type):
    X, Y = make_blobs([0, 1], [50, 50])
    upload_dataset(client, "train.pt", (10 * X).long(), Y)
    assert start_training(client, model_type, "train.pt", episodes=1)["data"]["startTraining"]["success"]


@pytest.mark.parametrize("model_type", ["EquineProtonet", "EquineGP"])
def test_features_and_labels_that_require_grad_train(client, model_type):
    X, Y = make_blobs([0, 1], [50, 50])
    upload_dataset(client, "train.pt", X.requires_grad_(), Y.float().requires_grad_())
    assert start_training(client, model_type, "train.pt", episodes=1)["data"]["startTraining"]["success"]


@pytest.mark.parametrize("heading", ["label", "labels"])
def test_both_headings_of_the_label_column_are_read(client, heading):
    X, Y = make_blobs([4, 6], [40, 30])
    upload_training_data(client, "train.csv", X, Y, heading)
    assert start_training(client, "EquineGP", "train.csv", episodes=1)["data"]["startTraining"]["success"]
    assert load_model("trained").embedding_model.net[0].in_features == 3
    assert get_summary(client, "trained.eq")["numTrainExamples"] == [
        {"label": "4", "numExamples": 40}, {"label": "6", "numExamples": 30}
    ]


def test_the_embedding_network_follows_the_request(client):
    X, Y = make_blobs([0, 1, 2], [50, 50, 50])
    upload_dataset(client, "train.pt", X, Y)

    start_training(
        client, "EquineProtonet", "train.pt", episodes=1, hiddenSizes=[8, 4], activation="tanh", embOutDim=5, supportSize=7
    )
    model = load_model("trained")
    assert eq.embedding_recipe(model.embedding_model) == {
        "builder": "equine.mlp",
        "kwargs": {"in_features": 3, "hidden_sizes": [8, 4], "out_features": 5, "activation": "tanh"},
    }
    assert [len(examples) for examples in model.get_support().values()] == [7, 7, 7]


@pytest.mark.parametrize("model_type, defaults", [
    ("EquineProtonet", {"num_episodes": 1000, "support_size": 25}),
    ("EquineGP", {"num_epochs": 100, "support_size": 10}),
])
def test_the_defaults_of_training(client, model_type, defaults):
    X, Y = make_blobs([0, 1], [50, 50])
    upload_dataset(client, "train.pt", X, Y)

    model_class = getattr(eq, model_type)
    with patch.object(model_class, "train_model", autospec=True, side_effect=model_class.train_model) as train_model:
        response = post_graphql(client, """
            mutation Test($trainModelType: String!) {
              startTraining(
                newModelName: "trained", trainModelType: $trainModelType, sampleFilenames: ["train.pt"], replace: true
              ) { success }
            }
        """, trainModelType=model_type)
    assert response["data"]["startTraining"]["success"]
    assert defaults.items() <= train_model.call_args.kwargs.items()
    assert eq.embedding_recipe(load_model("trained").embedding_model)["kwargs"] == {
        "in_features": 3, "hidden_sizes": [64, 64], "out_features": 3, "activation": "relu"
    }


def get_samples(client, X):
    upload_dataset(client, "samples.pt", X)
    return post_graphql(client, RUN_INFERENCE, modelName="trained", sampleFilenames=["samples.pt"])["data"]["runInference"]["samples"]


@pytest.mark.parametrize("model_type, num_classes, rows, noise, episodes", [("EquineProtonet", 3, 600, 5, 600), ("EquineGP", 20, 40, 1.5, 100)])
def test_a_model_is_as_confident_as_it_is_accurate(client, model_type, num_classes, rows, noise, episodes):
    generator = torch.Generator().manual_seed(0)
    centers = torch.randn(num_classes, 64, generator=generator)
    Y = torch.arange(num_classes).repeat_interleave(rows)
    X = centers[Y] + noise * torch.randn(len(Y), 64, generator=generator)
    test = torch.arange(len(Y)) % 2 == 0
    upload_dataset(client, "train.pt", X[~test], Y[~test])
    assert start_training(client, model_type, "train.pt", hiddenSizes=[64], episodes=episodes, supportSize=10)["data"]["startTraining"]["success"]
    if model_type == "EquineGP": # the final model trains on every example
        assert sum(count["numExamples"] for count in get_summary(client, "trained.eq")["numTrainExamples"]) == 400

    best = [max(sample["labels"], key=lambda label: label["confidence"]) for sample in get_samples(client, X[test])]
    accuracy = sum(label["label"] == str(true.item()) for label, true in zip(best, Y[test])) / len(best)
    assert accuracy > 0.6
    assert abs(sum(label["confidence"] for label in best) / len(best) - accuracy) < 0.07


@pytest.mark.parametrize("rows", [[4, 3], [6, 5]])
def test_an_equine_gp_trains_on_few_rows(client, rows):
    X, Y = make_blobs([0, 1], rows)
    upload_dataset(client, "train.pt", X, Y)
    assert start_training(client, "EquineGP", "train.pt", episodes=1)["data"]["startTraining"]["success"]


@pytest.mark.parametrize("model_type", ["EquineProtonet", "EquineGP"])
def test_samples_have_the_predictions_of_equine(client, model_type):
    X, Y = make_blobs([0, 1, 2], [40, 40, 40])
    upload_dataset(client, "train.pt", X, Y)
    assert start_training(client, model_type, "train.pt", episodes=5)["data"]["startTraining"]["success"]
    X = torch.cat([X[::10], -3 * X[::10]])
    samples, expected = get_samples(client, X), load_model("trained").predict(X)
    assert [sample["ood"] for sample in samples] == pytest.approx(expected.ood_scores.tolist())
    confidences = [label["confidence"] for sample in samples for label in sample["labels"]]
    assert confidences == pytest.approx(expected.classes.flatten().tolist())


def test_several_files_are_joined(client):
    X, Y = make_blobs([1, 2, 3], [40, 40, 40])
    upload_training_data(client, "first.csv", X[:60], Y[:60])
    upload_training_data(client, "second.pt", X[60:], Y[60:])
    start_training(client, "EquineGP", "", sampleFilenames=["first.csv", "second.pt"], episodes=1)
    assert [count["numExamples"] for count in get_summary(client, "trained.eq")["numTrainExamples"]] == [40, 40, 40]


def upload_table(client, filename, table):
    assert upload(client, "uploadFile", filename, table.to_csv(index=False).encode())["data"]["uploadFile"]["success"]


@pytest.mark.parametrize("model_type", ["EquineProtonet", "EquineGP"])
def test_columns_are_found_by_name_in_any_order(client, model_type):
    X, Y = make_blobs([0, 1, 2], [40, 40, 40])
    names = ["width", "height", "weight"]
    table = pd.DataFrame(X.numpy(), columns=names).assign(label=Y.numpy())
    upload_table(client, "first.csv", table[:60])
    upload_table(client, "second.csv", table[60:][["weight", "label", "width", "height"]])
    assert start_training(client, model_type, "", sampleFilenames=["first.csv", "second.csv"])["data"]["startTraining"]["success"]

    answers = []
    for order in itertools.permutations(names):
        upload_table(client, "samples.csv", table[list(order)])
        upload_table(client, "labeled.csv", table[[*order, "label"]])
        samples = post_graphql(client, RUN_INFERENCE, modelName="trained", sampleFilenames=["samples.csv"])["data"]["runInference"]["samples"]
        test = post_graphql(client, TEST_MODEL, modelName="trained", filenames=["labeled.csv"])["data"]["testModel"]
        features = post_graphql(client, SAMPLE_FEATURES, runId=test.pop("runId"), dataIndex=70)["data"]["renderInferenceFeatureData"]
        assert features == {"columnHeaders": names, "featureData": pytest.approx(X[70].tolist())}
        answers.append((samples, test))
    assert_most_are_right(answers[0][0], [str(label) for label in Y.tolist()])
    assert all(answer == answers[0] for answer in answers)


@pytest.mark.parametrize("columns, differences", [
    (["width", "height"], "Missing: 'weight'."),
    (["weight", "height", "width", " age"], "Unknown: ' age'."),
    (["width", "height", "1", "2", "3", "4", "5", "6", "7"], "Missing: 'weight'. Unknown: '1', '2', '3', '4', '5' and 2 more."),
])
def test_a_table_with_other_columns_is_explained(client, columns, differences):
    X, Y = make_blobs([0, 1], [40, 40])
    upload_table(client, "train.csv", pd.DataFrame(X.numpy(), columns=["width", "height", "weight"]).assign(label=Y.numpy()))
    start_training(client, "EquineGP", "train.csv", episodes=1)
    other = pd.DataFrame(torch.ones(2, len(columns)).numpy(), columns=columns)
    upload_table(client, "other.csv", other)
    upload_table(client, "labeled.csv", other.assign(label=[0, 1]))

    run = post_graphql(client, RUN_INFERENCE, modelName="trained", sampleFilenames=["other.csv"])["errors"][0]["message"]
    test = post_graphql(client, TEST_MODEL, modelName="trained", filenames=["labeled.csv"])["errors"][0]["message"]
    training = refusal(client, "EquineGP", "", sampleFilenames=["train.csv", "labeled.csv"])
    for filename, message in (("other.csv", run), ("labeled.csv", test), ("labeled.csv", training)):
        assert message.startswith(f"Data file '{filename}' has other columns than expected. {differences} Use the same column names in all files")


def test_training_again_under_a_name_replaces_the_model(client):
    for labels in ([0, 1], [7, 8, 9]):
        X, Y = make_blobs(labels, [40] * len(labels))
        upload_dataset(client, "train.pt", X, Y)
        start_training(client, "EquineGP", "train.pt", episodes=1)
        names = [count["label"] for count in get_summary(client, "trained.eq")["numTrainExamples"]]
        assert names == [str(label) for label in labels]


def test_a_training_takes_the_place_of_a_model_only_if_asked(client):
    upload_dataset(client, "train.pt", *make_blobs([0, 1], [40, 40]))
    assert start_training(client, "EquineGP", "train.pt", episodes=1)["data"]["startTraining"]["success"]
    file = Path(SERVER_CONFIG.MODEL_FOLDER_PATH, "trained.eq")
    old = file.read_bytes()

    error, = post_graphql(client, 'mutation { startTraining(newModelName: "trained", trainModelType: "EquineGP", sampleFilenames: ["train.pt"]) { success } }')["errors"]
    assert error["message"].startswith("The server already has a model named 'trained.eq'. Choose another name")
    assert error["extensions"]["argument"] == "replace"
    assert file.read_bytes() == old

    file.unlink()
    assert start_training(client, "EquineGP", "train.pt", episodes=1, replace=False)["data"]["startTraining"]["success"]


@pytest.mark.parametrize("name, same_file", [("trained", "trained"), ("trained", "TRAINED"), ("\u00e9", "e\u0301")])
def test_a_training_keeps_its_name_until_it_ends(client, monkeypatch, name, same_file):
    upload_dataset(client, "train.pt", *make_blobs([0, 1], [40, 40]))
    refusals = []

    def train_meanwhile(function, *args):
        refusals.append(get_error(client, "EquineGP", "train.pt", newModelName=same_file))
        refusals.append(upload(client, "uploadModel", f"{same_file}.eq", SMALL_MODEL.read_bytes(), "replace: true")["errors"][0])
        raise ValueError("This training fails.")

    monkeypatch.setattr(mutation_resolvers, "run_in_training_process", train_meanwhile)
    assert refusal(client, "EquineGP", "train.pt", newModelName=name) == "This training fails."
    assert refusals[0]["message"] == f"The server is training another model named '{same_file}.eq' now. Choose another name."
    assert refusals[0]["extensions"]["argument"] == "newModelName"
    assert refusals[1]["message"].startswith(f"The server is training a model named '{same_file}.eq' now. Rename your file")
    assert upload(client, "uploadModel", f"{same_file}.eq", SMALL_MODEL.read_bytes(), "replace: true")["data"]["uploadModel"]["success"]


def test_a_training_that_starts_while_a_model_is_stored_does_not_replace_it(app):
    upload_dataset(app.test_client(), "train.pt", *make_blobs([0, 1], [40, 40]))
    file = Path(SERVER_CONFIG.MODEL_FOLDER_PATH, "stored.eq")
    with ThreadPoolExecutor() as threads:
        with mutation_resolvers.models_lock: # an upload holds it from the look for a model of its name to the storage
            training = threads.submit(start_training, app.test_client(), "EquineGP", "train.pt", newModelName="stored", episodes=1, replace=False)
            assert not wait([training], timeout=1).done
            file.write_bytes(SMALL_MODEL.read_bytes())
        error, = training.result()["errors"]
    assert error["extensions"]["argument"] == "replace"
    assert file.read_bytes() == SMALL_MODEL.read_bytes()


@pytest.mark.parametrize("name", ["../escaped", "a/b", ""])
def test_a_model_name_with_a_path_is_refused(client, name):
    upload_dataset(client, "train.pt", *make_blobs([0, 1], [10, 10]))
    message = refusal(client, "EquineGP", "train.pt", newModelName=name, episodes=1)
    assert "is not a file name" in message or "has no name" in message
    assert not os.path.exists(os.path.join(SERVER_CONFIG.OUTPUT_FOLDER, "escaped.eq"))


def test_a_small_class_is_named_by_its_label(client):
    upload_dataset(client, "train.pt", *make_blobs([1, 2, 7], [50, 50, 20]))
    message = refusal(client, "EquineProtonet", "train.pt")
    assert message == (
        "Class 7 has 16 training example(s) after a fifth of its examples is set aside for calibration; "
        "it needs at least 26. Add examples to that class or choose a smaller support size."
    )


def test_a_class_with_too_few_calibration_examples_needs_more(client):
    upload_dataset(client, "train.pt", *make_blobs([1, 7], [50, 5]))
    assert refusal(client, "EquineProtonet", "train.pt", supportSize=2) == (
        "Class 7 has 1 calibration example(s) after a fifth of its examples is set aside for calibration; "
        "it needs at least 2. Add examples to that class."
    )


def test_a_class_of_equal_examples_is_explained(client):
    upload_dataset(client, "train.pt", torch.eye(3).repeat_interleave(60, 0), torch.tensor([4, 5, 6]).repeat_interleave(60))
    assert refusal(client, "EquineProtonet", "train.pt", episodes=1) == (
        "The examples of class 4 are too much alike to learn how unusual a new one is. "
        "Add rows with other values to that class."
    )


@pytest.mark.parametrize("model_type, argument, value, reason", [
    ("EquineProtonet", "supportSize", 1, "The support size (supportSize) is 1. Give at least 2 for an EquineProtonet"),
    ("EquineGP", "supportSize", 0, "The support size (supportSize) is 0. Give at least 1 for an EquineGP"),
    ("EquineProtonet", "embOutDim", -1, "(embOutDim) is -1. Give at least 1 for an EquineProtonet, or 0 for automatic."),
    ("EquineGP", "embOutDim", 2, "(embOutDim) is 2. Give at least 3 for an EquineGP, or 0 for automatic."),
    ("EquineGP", "hiddenSizes", [8, 0], "(hiddenSizes) must be at most 64 whole numbers above 0"),
    ("EquineGP", "hiddenSizes", [4] * 65, "(hiddenSizes) must be at most 64 whole numbers above 0"),
    ("EquineGP", "newModelName", "a" * 300, "takes 303 bytes"),
])
def test_arguments_are_checked_before_the_data_is_read(client, model_type, argument, value, reason):
    assert reason in refusal(client, model_type, "missing.pt", **{argument: value})


@pytest.mark.parametrize("content, reason", [
    (b"0,1\n1.0,2.0\n", "has no 'label' column. Put the class of each row"),
    (b"0,label,labels\n1.0,2,2\n", "has both a 'label' and a 'labels' column. Put the class of each row"),
    (b"0,1,label\n1.0,2.0,0.5\n", "one is 0.5"),
    (b"0,1,label\n1.0,2.0,1\n1.0,2.0, \n", "has no label in row 2 of its data. Give the row its class or remove it."),
    (b"0,1,label\n1.0,2.0,cat\n1.0,2.0,\n", "has no label in row 2 of its data"),
    (b"0,color,label\n1.0,red,cat\n", "has columns that are not numbers: color"),
    (b"0,1,label\n1.0,2.0,4\n", "All the training data has the label 4"),
])
def test_unusable_csv_files_are_explained(client, content, reason):
    upload(client, "uploadFile", "bad.csv", content)
    assert reason in refusal(client, "EquineGP", "bad.csv")


@pytest.mark.parametrize("tensors, reason", [
    ([torch.ones(4, 2)], "has no labels"),
    ([torch.ones(4), torch.arange(4)], "has shape (4,)"),
    ([torch.ones(4, 1, 2, 2), torch.arange(4)], "has shape (4, 1, 2, 2)"),
    ([torch.ones(4, 2), torch.eye(4)], "The labels have shape (4, 4)"),
])
def test_unusable_datasets_are_explained(client, tensors, reason):
    upload_dataset(client, "bad.pt", *tensors)
    assert reason in refusal(client, "EquineGP", "bad.pt")


def test_other_bad_requests_are_explained(client):
    upload_dataset(client, "train.pt", *make_blobs([0, 1], [40, 40]))
    upload_dataset(client, "wide.pt", torch.ones(4, 5), torch.arange(4))
    upload(client, "uploadFile", "text.pt", b"not a tensor")

    for episodes in (0, -5):
        assert refusal(client, "EquineGP", "train.pt", episodes=episodes).startswith(f"The number of episodes is {episodes}.")
    assert "relu" in refusal(client, "EquineGP", "train.pt", activation="step")
    assert "Use 'EquineProtonet' or 'EquineGP'" in refusal(client, "Equine", "train.pt")
    assert "Select at least one" in refusal(client, "EquineGP", "", sampleFilenames=[])
    assert "holds more than tensors" in refusal(client, "EquineGP", "text.pt")
    assert "(3,) in 'train.pt', (5,) in 'wide.pt'" in refusal(
        client, "EquineGP", "", sampleFilenames=["train.pt", "wide.pt"]
    )


@pytest.mark.parametrize("model_type", ["EquineProtonet", "EquineGP"])
def test_values_that_are_too_large_are_explained(client, model_type):
    X, Y = make_blobs([1, 2], [40, 40])
    upload_dataset(client, "train.pt", 1e30 * X, Y)
    assert refusal(client, model_type, "train.pt") == (
        "The training reached numbers that are too large to compute with. "
        "Give the columns a smaller scale, such as 0 to 1, and upload the data again."
    )


@pytest.mark.parametrize("argument, filename, variables", [
    ("sampleFilenames", "missing.csv", {}),
    ("sampleFilenames", "small.pt", {}),
    ("newModelName", "small.pt", {"newModelName": "a" * 300}),
    ("activation", "small.pt", {"activation": "step"}),
    ("hiddenSizes", "small.pt", {"hiddenSizes": [10**6, 10**6], "supportSize": 2}),
])
def test_a_refusal_names_the_argument_that_it_is_about(client, argument, filename, variables):
    upload_dataset(client, "small.pt", *make_blobs([1, 2], [20, 20]))
    assert get_error(client, "EquineProtonet", filename, **variables)["extensions"] == {"argument": argument}


def test_a_network_with_too_many_parameters_is_explained(client):
    upload_dataset(client, "train.pt", *make_blobs([1, 2], [20, 20]))
    assert refusal(client, "EquineGP", "train.pt", hiddenSizes=[10**5, 10**5]) == (
        "The embedding network would have 10000800003 parameters, and 1000000000 are the most that EQUINE allows. "
        "Choose smaller hidden layer sizes or a smaller embedding output dimension."
    )


def temperature_stays(model_type):
    """What a user reads when EQUINE cannot fit the temperature of a model of this type."""
    predicts = {
        "EquineProtonet": "classifies every example set aside for calibration correctly, or predicts them",
        "EquineGP": "predicts the examples set aside for calibration",
    }[model_type]
    return (
        f"The temperature (which sets how confident the model is) stays at 1: the model {predicts} so badly that the best "
        "temperature makes the class probabilities nearly equal, which a far too large value can cause when there are few "
        "examples. To fit one, upload more examples and train again."
    )


def upload_two_classes(client):
    """Upload classes that a model can tell apart always, sometimes and never, as easy.pt, hard.pt and equal.pt."""
    X, Y = make_blobs([3, 7], [200, 200])
    corners = 8 * torch.eye(3)[(Y == 7).long()]
    upload_dataset(client, "easy.pt", corners + 0.1 * (X - corners), Y)
    upload_dataset(client, "hard.pt", X + 6 * torch.randn(X.shape), Y)
    upload_dataset(client, "equal.pt", torch.ones_like(X), Y)


@pytest.mark.parametrize("model_type, filename, warned", [
    ("EquineProtonet", "easy.pt", True),
    ("EquineProtonet", "hard.pt", False),
    ("EquineGP", "easy.pt", False),
    ("EquineGP", "equal.pt", True),
])
def test_a_warning_of_equine_comes_with_the_model(client, model_type, filename, warned):
    upload_two_classes(client)
    trained = start_training(client, model_type, filename)["data"]["startTraining"]
    assert trained == {"success": True, "warnings": [temperature_stays(model_type)] if warned else []}
    assert (load_model("trained").temperature.item() == 1) == warned


@pytest.mark.parametrize("model_type", ["EquineProtonet", "EquineGP"])
def test_only_warnings_of_equine_are_shown_and_each_once(client, model_type):
    model_class = getattr(eq, model_type)
    train_model = model_class.train_model

    def warn_and_train(*args, **kwargs):
        # one warning from the place of EQUINE's warnings, and one from another place
        warnings.warn_explicit("Class 1 shares the pooled KDE.", UserWarning, mutation_resolvers.__file__, 1)
        warnings.warn_explicit("Class 1 is on the CPU.", UserWarning, torch.__file__, 1)
        return train_model(*args, **kwargs)

    upload_two_classes(client)
    with patch.object(model_class, "train_model", warn_and_train), pytest.warns(UserWarning) as logged:
        trained = start_training(client, model_type, "hard.pt")["data"]["startTraining"]
    assert trained == {"success": True, "warnings": ["Class 7 shares the pooled KDE."]}
    assert {"Class 1 shares the pooled KDE.", "Class 1 is on the CPU."} <= {str(warning.message) for warning in logged}


FAR_EXAMPLES = (
    "the model prefers another class to their label by more than 10 times the median range of its logits. "
    "Check them for far too large values."
)


@pytest.mark.parametrize("warning, rows, explanation", [
    (
        f"1 of 200 calibration examples (the first in row 3) are left out of the temperature's fit: {FAR_EXAMPLES}",
        [2, 5, 9, 11],
        "1 of 200 examples set aside for calibration (the first is example 2 of b.csv, counting from 1) are left out of "
        f"the fit of the temperature (which sets how confident the model is): {FAR_EXAMPLES}",
    ),
    (
        "2 of 100 calibration examples (the first in row 0) are too many to leave out, and may decide the temperature: "
        f"{FAR_EXAMPLES}",
        [2, 5, 9, 11],
        "2 of 100 examples set aside for calibration (the first is example 3 of a.csv, counting from 1) are too many to "
        f"leave out, and may decide the temperature (which sets how confident the model is): {FAR_EXAMPLES}",
    ),
    (
        f"1 of 200 calibration examples (the first in row 3) are left out of the temperature's fit: {FAR_EXAMPLES}",
        [], # with no rows given, the example is not named
        "1 of 200 examples set aside for calibration are left out of the fit of the temperature (which sets how "
        f"confident the model is): {FAR_EXAMPLES}",
    ),
])
def test_a_warning_names_an_example_only_by_its_place_in_its_file(warning, rows, explanation):
    filenames = ["a.csv"] * 10 + ["b.csv"] * 10
    assert explain_warning(warning, ["3", "7"], filenames, rows) == explanation


def test_a_protonet_warns_about_a_far_example_without_a_row(client):
    X, Y = make_blobs([3, 7], [200, 200])
    X = X + 6 * torch.randn(X.shape)
    X[torch.randperm(len(X))[:5]] *= 1e4
    upload_dataset(client, "train.pt", X, Y)
    assert start_training(client, "EquineProtonet", "train.pt")["data"]["startTraining"]["warnings"] == [
        "1 of 80 examples set aside for calibration are left out of the fit of the temperature (which sets how confident "
        f"the model is): {FAR_EXAMPLES}"
    ]


def test_the_words_of_equine_about_a_far_example_are_known():
    model = eq.EquineProtonet(torch.nn.Identity(), 3)
    X, Y = make_blobs([0, 1], [100, 100])
    X = X + 4 * torch.randn(X.shape)
    model.update_support(X[::2], Y[::2], calib_frac=0.2)
    X[21, 1] = 1e9
    with pytest.warns(UserWarning) as caught:
        model.calibrate_temperature(X[1::2], Y[1::2])
    explanation = explain_warning(str(caught[0].message), ["3", "7"], ["a.csv"] * 200, list(range(1, 200, 2)))
    assert explanation.startswith(
        "1 of 100 examples set aside for calibration (the first is example 22 of a.csv, counting from 1) are left out"
    )


def test_numbers_name_classes():
    for labels in (torch.tensor([5, 2, 2]), torch.tensor([5.0, 2.0, 2.0])):
        assert name_labels(labels) == ["5", "2", "2"]
    assert name_labels(torch.tensor([0, 2**53 - 1], dtype=torch.float64)) == ["0", "9007199254740991"]
    with pytest.raises(ValueError, match=r"below 2\*\*53, and one is 1e\+20"):
        name_labels(torch.tensor([0, 1e20, 3e20], dtype=torch.float64))


def test_a_label_has_the_same_name_in_every_file(client):
    upload(client, "uploadFile", "numbers.csv", b"a,label\n1,01\n2,2.0\n")
    upload(client, "uploadFile", "both.csv", b"a,label\n1,01\n2,2\n3,2.5 mm\n4,B\n")
    assert combine_data_files(["numbers.csv", "both.csv"], is_train=True)[1] == ["1", "2", "1", "2", "2.5 mm", "B"]


@pytest.mark.parametrize("labels, names", [
    (["10", "9", "-1", "9"], ["-1", "9", "10"]),
    (["dog", "cat", "dog", "10", "9"], ["10", "9", "cat", "dog"]),
])
def test_classes_are_in_the_order_of_numbers_or_of_the_alphabet(labels, names):
    indices, classes = index_classes(labels)
    assert classes == names and [classes[index] for index in indices.tolist()] == labels


@pytest.mark.parametrize("model_type", ["EquineProtonet", "EquineGP"])
def test_the_label_column_can_hold_names(client, model_type):
    X, Y = make_blobs([0, 1, 2], [60, 60, 60])
    names = ["no defect", "None", "2b"] # a reader of tables takes None for a missing value
    true_names = [names[label] for label in Y.tolist()]
    upload(client, "uploadFile", "train.csv", pd.DataFrame(X.numpy()).assign(label=[f" {name}" for name in true_names]).to_csv(index=False).encode())
    assert start_training(client, model_type, "train.csv")["data"]["startTraining"]["success"]
    assert assert_labels_are_consistent(client, "trained.eq", X, true_names) == ["2b", "None", "no defect"]
    assert {entry["label"] for entry in get_summary(client, "trained.eq")["numTrainExamples"]} == set(names)


def test_only_model_files_are_uploaded_as_models(client):
    message = upload(client, "uploadModel", "embedding.jit", b"content")["errors"][0]["message"]
    assert message == "'embedding.jit' is not a model file. Upload one whose name ends in .eq."
