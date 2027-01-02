# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT

import json
import numpy as np
import os
import pandas as pd
import pytest
import threading
from concurrent.futures import ThreadPoolExecutor
from contextlib import nullcontext
from functools import partial
from pathlib import Path

from equine_webapp.graphql import mutation_resolvers
from equine_webapp.graphql.mutation_resolvers import resolve_upload_file, resolve_upload_model
from equine_webapp.tests.train_model_for_testing import TEST_MODEL_CONFIG
from equine_webapp.tests.utils import upload
from equine_webapp.utils import SERVER_CONFIG, open_model

LEGACY_MODELS = Path(__file__).parent / "legacy_models"


def test_mutation_uploadFile(client):
    # make a temporary test folder
    folder = os.path.join(SERVER_CONFIG.OUTPUT_FOLDER, "upload_model_test/")
    Path(folder).mkdir(parents=True, exist_ok=True)
    
    # save a dummy csv file
    test_df = pd.DataFrame( [[1.0,2.0,3.0],[4.0,5.0,6.0]] )
    test_df.to_csv(os.path.join(folder, "test_upload_data_file.csv"),index=False, index_label=False)

    #https://flask.palletsprojects.com/en/2.3.x/testing/#form-data
    response = client.post("/graphql", data={
        "map": json.dumps({"test_upload_data_file.csv": ["variables.file"]}),
        "test_upload_data_file.csv": ((Path(folder) / "test_upload_data_file.csv").open("rb"), "test_upload_data_file.csv"),
        "operations": json.dumps({
            "query": """mutation UploadSampleFile($file: Upload!) {
              uploadFile(file:$file) {
                success
              }
            }""",
            "variables": { "file": None}
        }),
    })
    
    assert response.json["data"]["uploadFile"]["success"]

    uploaded_df = pd.read_csv(
        os.path.join(SERVER_CONFIG.UPLOAD_FOLDER_PATH, "test_upload_data_file.csv"),
    )
    assert np.array_equal(test_df.values,uploaded_df.values)


class PartialUpload:
    """An upload that writes half of its content, looks at the file it replaces, and may then fail."""
    filename = "replaced.eq"

    def __init__(self, replaced_file, content, fails):
        self.replaced_file = replaced_file
        self.content = content
        self.fails = fails

    def save(self, path):
        half = len(self.content) // 2
        with open(path, "wb") as file:
            file.write(self.content[:half])
            file.flush()
            self.content_during_upload = self.replaced_file.read_bytes()
            if self.fails:
                raise OSError("connection lost")
            file.write(self.content[half:])


@pytest.mark.parametrize("resolve, folder", [
    (resolve_upload_file, SERVER_CONFIG.UPLOAD_FOLDER_PATH),
    (partial(resolve_upload_model, replace=True), SERVER_CONFIG.MODEL_FOLDER_PATH),
], ids=["uploadFile", "uploadModel"])
@pytest.mark.parametrize("fails", [False, True])
def test_a_file_is_replaced_once_its_upload_is_complete(resolve, folder, fails):
    stored_file = Path(folder) / PartialUpload.filename
    stored_file.write_bytes(b"old content")
    files_before = sorted(os.listdir(folder))
    model = Path(SERVER_CONFIG.MODEL_FOLDER_PATH, TEST_MODEL_CONFIG["model_name"]).read_bytes()
    upload = PartialUpload(stored_file, model, fails)

    with pytest.raises(OSError) if fails else nullcontext():
        resolve(None, None, upload)
    assert upload.content_during_upload == b"old content"
    assert stored_file.read_bytes() == (b"old content" if fails else model)
    assert sorted(os.listdir(folder)) == files_before
    stored_file.unlink()


@pytest.mark.parametrize("change, reason", [
    (lambda model: b"hello", "'good.eq' is not an EQUINE model file"),
    (lambda model: model[:-1], "'good.eq' "),
    (lambda model: (LEGACY_MODELS / "gp_0_1_8.eq").read_bytes(), "'good.eq' was saved by EQUINE 0.1 and must be converted once"),
], ids=["no model", "cut off", "EQUINE 0.1"])
def test_a_file_that_is_no_usable_model_replaces_nothing(client, change, reason):
    folder = Path(SERVER_CONFIG.MODEL_FOLDER_PATH)
    model = (folder / TEST_MODEL_CONFIG["model_name"]).read_bytes()
    (folder / "good.eq").write_bytes(model)
    files_before = sorted(os.listdir(folder))

    message = upload(client, "uploadModel", "good.eq", change(model))["errors"][0]["message"]
    assert reason in message
    assert SERVER_CONFIG.OUTPUT_FOLDER not in message and ".upload" not in message
    assert (folder / "good.eq").read_bytes() == model
    assert sorted(os.listdir(folder)) == files_before
    (folder / "good.eq").unlink()


def make_two_models():
    """Two models whose files have the same size and differ in one byte of a weight."""
    model = (LEGACY_MODELS / "converted" / "gp_0_1_8.eq").read_bytes()
    return model, model[:-4] + bytes([model[-4] ^ 1]) + model[-3:]


def test_a_model_takes_the_place_of_another_one_only_if_asked(client):
    stored_file = Path(SERVER_CONFIG.MODEL_FOLDER_PATH, "taken.eq")
    old, new = make_two_models()
    assert upload(client, "uploadModel", "taken.eq", old)["data"]["uploadModel"]["success"]
    assert upload(client, "uploadModel", "taken.eq", old)["data"]["uploadModel"]["success"] # the same model again

    error, = upload(client, "uploadModel", "taken.eq", new)["errors"]
    assert error["message"].startswith("The server already has another model named 'taken.eq'.")
    assert error["extensions"]["argument"] == "replace"
    assert stored_file.read_bytes() == old

    assert upload(client, "uploadModel", "taken.eq", new, "replace: true")["data"]["uploadModel"]["success"]
    assert stored_file.read_bytes() == new
    stored_file.unlink()


def test_models_are_opened_at_the_same_time_and_only_one_gets_their_name(app, monkeypatch):
    both_opened = threading.Barrier(2)

    def open_and_wait_for_the_other(path, name):
        open_model(path, name)
        both_opened.wait(timeout=10)

    monkeypatch.setattr(mutation_resolvers, "open_model", open_and_wait_for_the_other)
    with ThreadPoolExecutor() as threads:
        answers = list(threads.map(lambda content: upload(app.test_client(), "uploadModel", "twins.eq", content), make_two_models()))
    Path(SERVER_CONFIG.MODEL_FOLDER_PATH, "twins.eq").unlink()
    refusals = [answer["errors"][0]["message"] for answer in answers if "errors" in answer]
    assert len(refusals) == 1 and refusals[0].startswith("The server already has another model named 'twins.eq'.")
