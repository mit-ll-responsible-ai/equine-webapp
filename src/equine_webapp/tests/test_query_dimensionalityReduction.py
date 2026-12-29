# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT

import random

import pytest

from equine_webapp.tests.train_model_for_testing import TEST_MODEL_CONFIG
from equine_webapp.tests.utils import assert_confidence_labels_are_valid, post_graphql

@pytest.mark.parametrize("method", ["pca", "tsne", "mds", "umap"])
def test_query_dimensionalityReduction(client, method):
    # create a NUM_VECTORS x VECTOR_SIZE matrix of random floats
    NUM_VECTORS = 30
    VECTOR_SIZE = 10
    data = []
    for i in range(NUM_VECTORS):
        data.append([random.uniform(-100, 100) for _ in range(VECTOR_SIZE)])

    response = client.post("/graphql", json={
        "query": """
          query DimensionalityReduction(
            $method: String!, 
            $data:[[Float!]!]!, 
            $nNeighbors: Int!,
          ) {
            dimensionalityReduction(method: $method, data:$data, nNeighbors:$nNeighbors) {
              continuity
              embeddings
              stress
              scree
              srho
              trustworthiness
            }
          }
        """,
        "variables": {
            "method": method,
            "data": data,
            "nNeighbors": 5,
        },
    })

    response_data = response.json["data"]["dimensionalityReduction"]

    assert response_data["continuity"] >= 0.0
    assert response_data["continuity"] <= 1.0

    assert response_data["stress"] >= 0.0

    assert response_data["srho"] >= 0.0
    assert response_data["srho"] <= 1.0

    assert response_data["trustworthiness"] >= 0.0
    assert response_data["trustworthiness"] <= 1.0

    assert len(response_data["embeddings"]) == NUM_VECTORS
    for embedding_2d in response_data["embeddings"]:
        assert len(embedding_2d) == 2 # correct embedding vector size
        all(isinstance(item, float) for item in embedding_2d) # all coordinates are floats

    if method != "pca":
        assert response_data["scree"] is None
        return
    assert len(response_data["scree"]) == 5
    all(isinstance(item, float) for item in response_data["scree"])
    all(item >= 0 for item in response_data["scree"])
    all(item <= 1 for item in response_data["scree"])


@pytest.mark.parametrize("num_equal", [1, 2, 3])
@pytest.mark.parametrize("support_size", range(1, 8))
def test_a_plot_of_few_or_equal_points_has_valid_metrics(client, support_size, num_equal):
    num_vectors = support_size + 2 # with the prototype and the sample
    data = [[random.uniform(-100, 100) for _ in range(10)] for _ in range(num_vectors)]
    data[:num_equal] = data[:1] * num_equal
    response = post_graphql(client, """
        query Test($data: [[Float!]!]!) {
          dimensionalityReduction(method: "pca", data: $data, nNeighbors: 5) { continuity embeddings scree srho stress trustworthiness }
        }
    """, data=data)

    plot = response["data"]["dimensionalityReduction"]
    assert len(plot["embeddings"]) == num_vectors
    assert all(0 <= plot[metric] <= 1 + 1e-9 for metric in ("continuity", "stress", "trustworthiness"))
    assert -1 <= plot["srho"] <= 1 + 1e-9
