# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
from pathlib import Path

from equine_webapp.model_manager import ModelManager


def load_as_list(path):
    return [Path(path).read_text()]


def test_an_unchanged_file_is_loaded_once(tmp_path):
    path = tmp_path / "model.eq"
    path.write_text("model")
    manager = ModelManager()

    model = manager.get_model(str(path), load_as_list)
    assert manager.get_model(str(path), load_as_list) is model


def test_a_changed_file_is_loaded_again(tmp_path):
    path = tmp_path / "model.eq"
    path.write_text("first model")
    manager = ModelManager()
    assert manager.get_model(str(path), load_as_list) == ["first model"]

    path.write_text("second model")
    assert manager.get_model(str(path), load_as_list) == ["second model"]
