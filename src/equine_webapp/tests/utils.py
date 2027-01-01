# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
import io
import json
import math
from collections import Counter

import pytest
import torch

from equine_webapp.tests.train_model_for_testing import TEST_MODEL_CONFIG

SUMMARY = """
    query Test($modelName: String!) {
      modelSummary(modelName: $modelName) {
        dateTrained lastModified modelType numTrainExamples { label numExamples }
      }
    }
"""
SUPPORT = """
    query Test($modelName: String!) {
      getPrototypeSupportEmbeddings(modelName: $modelName) {
        label
        prototype
        trainingExamples { coordinates inputData { dataIndex } labels { label confidence } }
      }
    }
"""
SUPPORT_FEATURES = """
    query Test($modelName: String!, $dataIndex: Int!) {
      renderSupportFeatureData(modelName: $modelName, dataIndex: $dataIndex) { featureData }
    }
"""
RUN_INFERENCE = """
    mutation Test($modelName: String!, $sampleFilenames: [String]!) {
      runInference(modelName: $modelName, sampleFilenames: $sampleFilenames) {
        samples { ood labels { label confidence } }
      }
    }
"""
TEST_MODEL = """
    mutation Test($modelName: String!, $filenames: [String!]!) {
      testModel(modelName: $modelName, filenames: $filenames) {
        brierScore brierSkillScore confusionMatrix expectedCalibrationError
        numTestExamples { label numExamples }
        runId
        samples { confidence inputData { dataIndex file } ood predictedLabel trueLabel }
      }
    }
"""


def assert_confidence_labels_are_valid(labels):
    assert len(labels) == TEST_MODEL_CONFIG["num_classes"] # correct number of classes
    sum_confidences = 0.0
    for label_idx, label in enumerate(labels):
        assert str(label_idx) == label["label"]

        # the confidence is between 0 and 1
        assert label["confidence"] >= 0.0
        assert label["confidence"] <= 1.0
        sum_confidences += label["confidence"] # sum the confidence scores
    assert math.isclose(sum_confidences, 1.0, abs_tol=0.00001) # the confidences sum close to 1


def post_graphql(client, query, **variables):
    """Send a GraphQL request and return its response as JSON."""
    return client.post("/graphql", json={"query": query, "variables": variables}).json


def upload(client, mutation, filename, content, options=""):
    """Upload bytes as a file, through uploadFile or uploadModel with these options, and return the response as JSON."""
    argument = {"uploadFile": "file", "uploadModel": "modelFile"}[mutation]
    return client.post("/graphql", data={
        "operations": json.dumps({
            "query": f"mutation Test($file: Upload!) {{ {mutation}({argument}: $file {options}) {{ success }} }}",
            "variables": {"file": None},
        }),
        "map": json.dumps({"0": ["variables.file"]}),
        "0": (io.BytesIO(content), filename),
    }).json


def upload_dataset(client, filename, *tensors):
    """Upload tensors as a TensorDataset."""
    content = io.BytesIO()
    torch.save(torch.utils.data.TensorDataset(*tensors), content)
    assert upload(client, "uploadFile", filename, content.getvalue())["data"]["uploadFile"]["success"]


def make_blobs(labels, examples_per_class):
    """Three features per example, with each class around its own corner."""
    generator = torch.Generator().manual_seed(0)
    X = torch.cat([
        torch.randn(count, 3, generator=generator) + 8 * torch.eye(3)[index]
        for index, count in enumerate(examples_per_class)
    ])
    return X, torch.tensor(labels).repeat_interleave(torch.tensor(examples_per_class))


def get_summary(client, model_name):
    return post_graphql(client, SUMMARY, modelName=model_name)["data"]["modelSummary"]


def assert_most_are_right(samples, true_names):
    """Compare the most confident label of each sample with its class."""
    predicted = [max(sample["labels"], key=lambda label: label["confidence"])["label"] for sample in samples]
    assert len(predicted) == len(true_names)
    assert sum(name == true for name, true in zip(predicted, true_names)) > 0.9 * len(true_names)


def assert_labels_are_consistent(client, model_name, X, true_names):
    """Compare every answer about a model's classes with the class of each example of X."""
    support = post_graphql(client, SUPPORT, modelName=model_name)["data"]["getPrototypeSupportEmbeddings"]
    data_index = 0
    for entry in support:
        for example in entry["trainingExamples"]:
            assert example["inputData"]["dataIndex"] == data_index
            features = post_graphql(client, SUPPORT_FEATURES, modelName=model_name, dataIndex=data_index)
            features = torch.tensor(features["data"]["renderSupportFeatureData"]["featureData"])
            row = (X - features).abs().sum(dim=1).argmin()
            assert true_names[row] == entry["label"]
            data_index += 1
        mean = torch.tensor([example["coordinates"] for example in entry["trainingExamples"]]).mean(dim=0)
        assert torch.allclose(torch.tensor(entry["prototype"]), mean, atol=1e-4)

    assert_most_are_right(
        [example for entry in support for example in entry["trainingExamples"]],
        [entry["label"] for entry in support for _ in entry["trainingExamples"]],
    )

    upload_dataset(client, "blobs.pt", X)
    response = post_graphql(client, RUN_INFERENCE, modelName=model_name, sampleFilenames=["blobs.pt"])
    assert_most_are_right(response["data"]["runInference"]["samples"], true_names)
    return [entry["label"] for entry in support]


def assert_test_matches_inference(result, samples, true_names, class_names, filenames):
    """Compare the answer of testModel with counts of what runInference says about the same examples."""
    likeliest = [max(sample["labels"], key=lambda label: label["confidence"]) for sample in samples]
    assert result["samples"] == [{
        "confidence": best["confidence"],
        "inputData": {"dataIndex": index, "file": filename},
        "ood": sample["ood"],
        "predictedLabel": best["label"],
        "trueLabel": true_name,
    } for index, (best, filename, sample, true_name) in enumerate(zip(likeliest, filenames, samples, true_names, strict=True))]

    pairs = Counter((true_name, best["label"]) for true_name, best in zip(true_names, likeliest))
    matrix = [[pairs[true_name, name] for name in class_names] for true_name in class_names]
    assert result["confusionMatrix"] == matrix
    assert result["numTestExamples"] == [{"label": name, "numExamples": sum(row)} for name, row in zip(class_names, matrix)]

    assert 0 < sum(row[index] for index, row in enumerate(matrix)) < len(samples) # some answers are right and some are wrong

    brier = sum((label["confidence"] - (label["label"] == true_name))**2 for sample, true_name in zip(samples, true_names) for label in sample["labels"]) / len(samples)
    assert result["brierScore"] == pytest.approx(brier, abs=1e-5)
    assert result["brierSkillScore"] == pytest.approx(1 - brier / (1 - 1 / len(class_names)), abs=1e-5)
    assert 0 <= result["expectedCalibrationError"] <= 1
