# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT

import os

from equine_webapp.tests.train_model_for_testing import TEST_MODEL_CONFIG
from equine_webapp.utils import get_model_path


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
