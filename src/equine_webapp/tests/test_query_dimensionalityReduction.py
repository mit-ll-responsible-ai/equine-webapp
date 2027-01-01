# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT

import random
from types import SimpleNamespace

import numpy as np
import pytest
from scipy.optimize import minimize
from sklearn.decomposition import PCA
from sklearn.metrics import pairwise_distances
from zadu import zadu

from equine_webapp.graphql import radial_layout
from equine_webapp.tests.utils import post_graphql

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


def radial_query(client, data):
    return post_graphql(client, """
        query Test($data: [[Float!]!]!) {
          dimensionalityReduction(method: "gp_radial", data: $data, nNeighbors: 3) {
            continuity embeddings scree srho stress trustworthiness
          }
        }
    """, data=np.asarray(data, dtype=float).tolist())


def test_gp_radial_preserves_query_distances_and_reports_final_metrics(client):
    data = np.random.default_rng(12).normal(size=(14, 8))
    result = radial_query(client, data)
    plot = result["data"]["dimensionalityReduction"]
    actual = np.asarray(plot["embeddings"])
    np.testing.assert_allclose(np.linalg.norm(actual[:-1] - actual[-1], axis=1),
                               np.linalg.norm(data[:-1] - data[-1], axis=1), atol=1e-10)

    pca = PCA(n_components=5, random_state=42).fit_transform(data)[:, :2]
    delta = pca[:-1] - pca[-1]
    initial = delta * (np.linalg.norm(data[:-1] - data[-1], axis=1)
                       / np.linalg.norm(delta, axis=1))[:, None]
    target = pairwise_distances(data[:-1])
    initial_error = np.square(pairwise_distances(initial) - target).sum()
    final_error = np.square(pairwise_distances(actual[:-1]) - target).sum()
    assert final_error < initial_error - 1e-6
    expected = zadu.ZADU([
        {"id": "tnc", "params": {"k": 3}}, {"id": "stress"}, {"id": "srho"}
    ], data).measure(actual)
    assert plot["stress"] == pytest.approx(expected[1]["stress"])
    assert plot["trustworthiness"] == pytest.approx(expected[0]["trustworthiness"])
    assert plot["continuity"] == pytest.approx(expected[0]["continuity"])
    assert plot["srho"] == pytest.approx(expected[2]["spearman_rho"])
    assert plot["scree"] is None


@pytest.mark.parametrize("data", [
    [[0, 0], [0, 0], [0, 0]],
    [[0, 0], [0, 0], [1, 0]],
    [[1], [2], [3]],
    [[-10, 0, 0], [10, 0, 0], [0, 10, 0], [0, -10, 0], [0, 0, 1], [0, 0, 0]],
])
def test_gp_radial_handles_duplicate_collinear_and_collapsed_points(client, data):
    data = np.asarray(data, dtype=float)
    plot = radial_query(client, data)["data"]["dimensionalityReduction"]
    actual = np.asarray(plot["embeddings"])
    assert actual.shape == (len(data), 2)
    assert np.isfinite(actual).all()
    np.testing.assert_allclose(np.linalg.norm(actual[:-1] - actual[-1], axis=1),
                               np.linalg.norm(data[:-1] - data[-1], axis=1), atol=1e-10)
    assert all(np.isfinite(plot[key]) for key in ("continuity", "stress", "trustworthiness", "srho"))


def test_gp_radial_surfaces_optimizer_failure(client, monkeypatch):
    monkeypatch.setattr(radial_layout, "minimize", lambda *args, **kwargs: SimpleNamespace(
        success=False, fun=np.nan, x=np.zeros(2), message="not a number"
    ))
    result = radial_query(client, [[0, 0], [1, 0], [0, 1], [1, 1]])
    assert "GP radial layout optimization failed: not a number" in result["errors"][0]["message"]


def test_gp_radial_uses_the_layout_at_the_iteration_limit(client, monkeypatch):
    results = []
    def stop_early(*args, **kwargs):
        results.append(minimize(*args, **{**kwargs, "options": {"maxiter": 2}}))
        return results[-1]
    monkeypatch.setattr(radial_layout, "minimize", stop_early)
    data = np.random.default_rng(12).normal(size=(14, 8))
    actual = np.asarray(radial_query(client, data)["data"]["dimensionalityReduction"]["embeddings"])
    assert not results[0].success
    angles, radii = np.r_[0, results[0].x], np.linalg.norm(data[:-1] - data[-1], axis=1)
    np.testing.assert_allclose(actual[:-1], radii[:, None] * np.column_stack((np.cos(angles), np.sin(angles))), atol=1e-10)
