# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
"""Trainings in processes besides the server's, as the server runs them"""
import os
import threading
import warnings
from concurrent.futures import ThreadPoolExecutor

import pytest

from equine_webapp.graphql.mutation_resolvers import run_in_training_process
from equine_webapp.tests.test_training import get_error, start_training, temperature_stays, upload_two_classes
from equine_webapp.tests.utils import get_summary, make_blobs, upload_dataset


def test_trainings_at_the_same_time_keep_their_own_warnings(app):
    upload_two_classes(app.test_client())
    done = threading.Event()

    def record_warnings():
        """Take the warnings of the server's process, as numba does when it compiles for a plot."""
        while not done.is_set():
            with warnings.catch_warnings(record=True):
                done.wait(0.001)

    def train(model_type, filename):
        return start_training(app.test_client(), model_type, filename, newModelName=model_type + filename)

    with ThreadPoolExecutor() as threads:
        threads.submit(record_warnings)
        trainings = [
            threads.submit(train, "EquineGP", "equal.pt"),
            threads.submit(train, "EquineProtonet", "easy.pt"),
            threads.submit(train, "EquineGP", "easy.pt"),
            threads.submit(train, "EquineProtonet", "hard.pt"),
        ]
        try:
            responses = [training.result() for training in trainings]
        finally:
            done.set()
    assert responses == [
        {"data": {"startTraining": {"success": True, "warnings": warned}}}
        for warned in ([temperature_stays("EquineGP")], [temperature_stays("EquineProtonet")], [], [])
    ]
    for model_type in ("EquineProtonet", "EquineGP"):
        assert get_summary(app.test_client(), model_type + "easy.pt.eq")["modelType"] == model_type


def test_a_refusal_comes_from_the_process(client):
    upload_dataset(client, "small.pt", *make_blobs([1, 2], [20, 20]))
    error = get_error(client, "EquineProtonet", "small.pt")
    assert error["message"].startswith("Class 1 has 16 training example(s)")
    assert error["extensions"] == {"argument": "sampleFilenames"}


def test_a_process_that_dies_is_explained():
    with pytest.raises(RuntimeError, match="^The training stopped before its end .* smaller hidden layer sizes"):
        run_in_training_process(os._exit, 1)
    assert run_in_training_process(abs, -1) == 1 # the next training finds a new process
