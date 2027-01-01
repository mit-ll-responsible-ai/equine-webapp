# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
import os

import pytest

from equine_webapp.tests.train_model_for_testing import TEST_MODEL_CONFIG
from equine_webapp.tests.utils import post_graphql, upload
from equine_webapp.utils import SERVER_CONFIG, get_file_path

RUN_INFERENCE = """
    mutation Test($modelName: String!, $sampleFilenames: [String]!) {
      runInference(modelName: $modelName, sampleFilenames: $sampleFilenames) { runId }
    }
"""


@pytest.mark.parametrize("name", ["", ".", "..", "../a.eq", "/a.eq", "a/b.eq", "a/..", "..\\a.eq", "a\0.eq"])
def test_names_that_lead_elsewhere_are_refused(name):
    with pytest.raises(ValueError, match="is not a file name"):
        get_file_path(SERVER_CONFIG.MODEL_FOLDER_PATH, name)


def test_names_that_are_too_long_are_refused(client):
    assert get_file_path("folder", "a" * 255) == os.path.join("folder", "a" * 255)
    with pytest.raises(ValueError, match="takes 256 bytes"):
        get_file_path("folder", "\u00e9" * 128)

    message = upload(client, "uploadFile", "a" * 300, b"content")["errors"][0]["message"]
    assert message.startswith("The name 'aaaaaaaaaaaaaaaaaaaa...' takes 300 bytes")


@pytest.mark.parametrize("mutation", ["uploadFile", "uploadModel"])
def test_an_upload_stays_in_its_folder(client, mutation):
    response = upload(client, mutation, "../escaped.eq", b"content")

    assert "'../escaped.eq' is not a file name" in response["errors"][0]["message"]
    assert not os.path.exists(os.path.join(SERVER_CONFIG.OUTPUT_FOLDER, "escaped.eq"))


def test_a_data_file_outside_the_uploads_is_not_read(client):
    with open(os.path.join(SERVER_CONFIG.OUTPUT_FOLDER, "private.csv"), "w") as file:
        file.write("0,1\n1.0,2.0\n")

    response = post_graphql(
        client, RUN_INFERENCE, modelName=TEST_MODEL_CONFIG["model_name"], sampleFilenames=["../private.csv"]
    )
    assert "'../private.csv' is not a file name" in response["errors"][0]["message"]


def test_a_missing_file_is_named_without_its_path(client):
    for model_name, data_file, missing in [
        ("missing.eq", "test_no_labels.csv", "Model file 'missing.eq'"),
        (TEST_MODEL_CONFIG["model_name"], "missing.csv", "Data file 'missing.csv'"),
    ]:
        response = post_graphql(client, RUN_INFERENCE, modelName=model_name, sampleFilenames=[data_file])
        message = response["errors"][0]["message"]
        assert message.startswith(f"{missing} is not on the server.")
        assert SERVER_CONFIG.OUTPUT_FOLDER not in message


def test_an_upload_does_not_replace_the_data_of_a_run(client):
    response = post_graphql(
        client, RUN_INFERENCE, modelName=TEST_MODEL_CONFIG["model_name"], sampleFilenames=["test_no_labels.csv"]
    )
    run_id = response["data"]["runInference"]["runId"]
    assert upload(client, "uploadFile", f"{run_id}_run_data.pt", b"content")["data"]["uploadFile"]["success"]

    response = post_graphql(client, """
        query Test($runId: Int!, $modelName: String!) {
          renderInferenceFeatureData(runId: $runId, modelName: $modelName, dataIndex: 0) { featureData }
        }
    """, runId=run_id, modelName=TEST_MODEL_CONFIG["model_name"])
    assert len(response["data"]["renderInferenceFeatureData"]["featureData"]) == TEST_MODEL_CONFIG["tensor_dim"]


def test_only_files_in_the_model_folder_are_downloaded(client):
    assert client.get(f"/api/models/{TEST_MODEL_CONFIG['model_name']}").status_code == 200
    assert client.get("/api/models/missing.eq").status_code == 404
    assert client.get("/api/models/..").status_code == 404
