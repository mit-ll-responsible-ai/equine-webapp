# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
"""Trainings in processes besides the server's, as the server runs them"""
import os
import signal
import subprocess
import sys
import threading
import time
import warnings
from concurrent.futures import ThreadPoolExecutor

import pytest

from equine_webapp.training_processes import get_processes, run_in_training_process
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


def test_a_training_finds_a_new_process_when_an_idle_one_has_died():
    died = run_in_training_process(os.getpid)
    processes = get_processes()
    os.kill(died, signal.SIGKILL)
    while not processes._broken:
        time.sleep(0.01)
    assert run_in_training_process(os.getpid) != died


# A server that has trained a model, or trains one. It prints "ready" from the training process.
SERVER = """
import logging, threading, time
from equine_webapp.training_processes import end_on_ctrl_c, run_in_training_process

def train(seconds):
    try:
        run_in_training_process(exec, f"import time, tqdm; list(tqdm.tqdm([])); print('ready', flush=True); time.sleep({seconds})")
    except RuntimeError:
        logging.exception("the server logs the errors of requests")

end_on_ctrl_c()
threading.Thread(target=train, args=(SECONDS,), daemon=True).start()
try:
    time.sleep(60)
except KeyboardInterrupt:
    pass
"""


@pytest.mark.skipif(not hasattr(os, "killpg"), reason="sends signals to a group of processes")
@pytest.mark.parametrize("seconds", [0, 60])
@pytest.mark.parametrize("ending", ["Ctrl-C", "kill"])
def test_training_processes_end_with_the_server(ending, seconds):
    server = subprocess.Popen(
        [sys.executable, "-c", SERVER.replace("SECONDS", str(seconds))], text=True, start_new_session=True,
        stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    assert server.stdout.readline() == "ready\n"
    time.sleep(0.2) # an idle process is idle by now
    if ending == "kill":
        server.kill()
    else:
        os.killpg(server.pid, signal.SIGINT)
    # the output ends when the last process that can write it has ended
    _, printed = server.communicate(timeout=20)
    if ending == "Ctrl-C":
        assert (server.returncode, [line for line in printed.splitlines() if "it/s]" not in line and line]) == (0, [])


@pytest.mark.skipif(not hasattr(signal, "pthread_sigmask"), reason="the system cannot block a signal")
def test_ctrl_c_is_blocked_in_a_training_process_from_its_start():
    assert signal.SIGINT in run_in_training_process(signal.pthread_sigmask, signal.SIG_BLOCK, [])
    assert signal.SIGINT not in signal.pthread_sigmask(signal.SIG_BLOCK, [])
