# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
import threading
from concurrent.futures import ThreadPoolExecutor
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


def test_two_models_that_load_at_once_leave_no_third(tmp_path):
    paths = [tmp_path / name for name in "abc"]
    for path in paths:
        path.write_text(path.name)
    manager, both = ModelManager(), threading.Barrier(2)
    manager.get_model(str(paths[0]), load_as_list)

    def load_with_the_other(path):
        both.wait(10)
        return load_as_list(path)

    with ThreadPoolExecutor(2) as threads:
        list(threads.map(lambda path: manager.get_model(str(path), load_with_the_other), paths[1:]))
    assert len(manager._models) == 2


def test_only_the_models_used_last_stay_loaded(tmp_path):
    a, b, c = (tmp_path / name for name in "abc")
    for path in (a, b, c):
        path.write_text(path.name)
    manager, loaded = ModelManager(), []

    def load(path):
        loaded.append(Path(path).name)
        return load_as_list(path)

    for path in (a, b, a, c, a, c, b):
        assert manager.get_model(str(path), load) == [path.name]
    assert loaded == ["a", "b", "c", "b"]
