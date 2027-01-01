# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT

import os

import equine as eq
import pytest
import torch

from equine_webapp.tests.train_model_for_testing import TEST_MODEL_CONFIG
from equine_webapp.tests.utils import post_graphql
from equine_webapp.utils import get_input_type, get_model_path


def test_query_models(client):
    response = client.post("/graphql", json={
        "query": """
            query QueryModels {
              models {
                name
                lastModified
              }
            }
        """,
    })
    results = response.json["data"]["models"]

    # this is the model we just trained in ariadne_server/tests/conftest.py
    trained_model = next(model for model in results if model["name"] == TEST_MODEL_CONFIG["model_name"])
    assert trained_model["lastModified"] == os.path.getmtime(get_model_path(TEST_MODEL_CONFIG["model_name"]))


@pytest.mark.parametrize("shape, has_examples, input_type", [((4,), True, "table"), ((1, 2, 2), True, None), ((4,), False, None)])
def test_a_model_of_rows_of_numbers_reads_tables(shape, has_examples, input_type):
    model = eq.EquineGP(torch.nn.Sequential(torch.nn.Flatten(), torch.nn.Linear(4, 3)), 3, 2)
    model.train_model(
        torch.utils.data.TensorDataset(torch.randn(20, *shape), torch.arange(20) % 2), loss_fn=torch.nn.CrossEntropyLoss(),
        opt=torch.optim.Adam(model.parameters()), num_epochs=1, batch_size=20, vis_support=has_examples, support_size=5,
    )
    assert get_input_type(model) == input_type


def test_the_summary_says_what_a_model_reads(client):
    summary = post_graphql(client, "query Test($name: String!) { modelSummary(modelName: $name) { inputType } }", name=TEST_MODEL_CONFIG["model_name"])
    assert summary["data"]["modelSummary"] == {"inputType": "table"}
