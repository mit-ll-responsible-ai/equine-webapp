# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT

import json
import numpy as np
import os
import pandas as pd
import pytest
from contextlib import nullcontext
from pathlib import Path

from equine_webapp.graphql.mutation_resolvers import resolve_upload_file, resolve_upload_model
from equine_webapp.utils import SERVER_CONFIG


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

    def __init__(self, replaced_file, fails):
        self.replaced_file = replaced_file
        self.fails = fails

    def save(self, path):
        with open(path, "w") as file:
            file.write("new ")
            file.flush()
            self.content_during_upload = self.replaced_file.read_text()
            if self.fails:
                raise OSError("connection lost")
            file.write("content")


@pytest.mark.parametrize("resolve, folder", [
    (resolve_upload_file, SERVER_CONFIG.UPLOAD_FOLDER_PATH),
    (resolve_upload_model, SERVER_CONFIG.MODEL_FOLDER_PATH),
], ids=["uploadFile", "uploadModel"])
@pytest.mark.parametrize("fails, content_after", [(False, "new content"), (True, "old content")])
def test_a_file_is_replaced_once_its_upload_is_complete(resolve, folder, fails, content_after):
    stored_file = Path(folder) / PartialUpload.filename
    stored_file.write_text("old content")
    files_before = sorted(os.listdir(folder))
    upload = PartialUpload(stored_file, fails)

    with pytest.raises(OSError) if fails else nullcontext():
        resolve(None, None, upload)
    assert upload.content_during_upload == "old content"
    assert stored_file.read_text() == content_after
    assert sorted(os.listdir(folder)) == files_before
    stored_file.unlink()
