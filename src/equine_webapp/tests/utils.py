# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
import io
import json
import math

from equine_webapp.tests.train_model_for_testing import TEST_MODEL_CONFIG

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


def upload(client, mutation, filename, content):
    """Upload bytes as a file, through uploadFile or uploadModel, and return the response as JSON."""
    argument = {"uploadFile": "file", "uploadModel": "modelFile"}[mutation]
    return client.post("/graphql", data={
        "operations": json.dumps({
            "query": f"mutation Test($file: Upload!) {{ {mutation}({argument}: $file) {{ success }} }}",
            "variables": {"file": None},
        }),
        "map": json.dumps({"0": ["variables.file"]}),
        "0": (io.BytesIO(content), filename),
    }).json
