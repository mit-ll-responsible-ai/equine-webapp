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
from concurrent.futures.process import BrokenProcessPool
from contextlib import suppress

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
    deadline = time.monotonic() + 20
    with pytest.raises(BrokenProcessPool): # the pool refuses work once it has seen that the process died
        while time.monotonic() < deadline:
            processes.submit(abs, -1).result(timeout=20)
    assert run_in_training_process(os.getpid) != died


# A server that launches its training process, or whose training process starts, trains or is idle, when it prints this state
SERVER = """
import hashlib, logging, multiprocessing, sys, threading, time
from equine_webapp.training_processes import end_on_ctrl_c, run_in_training_process

state, handles_ctrl_c = sys.argv[1], sys.argv[2] == "True"
if __name__ == "__mp_main__" and state == "starting":
    print(state, flush=True)
    time.sleep(1)

def launch(process, start=multiprocessing.context.SpawnProcess._Popen):
    launched = start(process)
    print(state, flush=True)
    time.sleep(1)
    return launched

def train():
    if state == "launching":
        multiprocessing.context.SpawnProcess._Popen = staticmethod(launch)
    try:
        run_in_training_process(exec, "import tqdm; list(tqdm.tqdm([]))")
        if state == "idle":
            print(state, flush=True)
        else:
            run_in_training_process(exec, f"import time; print('{state}', flush=True); time.sleep(60)")
    except RuntimeError:
        logging.exception("the server logs the errors of requests")

if __name__ == "__main__":
    if handles_ctrl_c:
        end_on_ctrl_c()
    threading.Thread(target=train, daemon=True).start()
    try:
        while True: # handles Ctrl-C only between two calls, later than the training process
            hashlib.pbkdf2_hmac("sha256", b"", b"", 10**6)
    except KeyboardInterrupt:
        pass
"""


@pytest.mark.skipif(not hasattr(os, "killpg"), reason="sends signals to a group of processes")
@pytest.mark.parametrize("state", ["launching", "starting", "training", "idle"])
@pytest.mark.parametrize("ending, handles_ctrl_c", [("Ctrl-C", True), ("Ctrl-C", False), ("kill", False)])
def test_training_processes_end_with_the_server(tmp_path, state, ending, handles_ctrl_c):
    (tmp_path / "server.py").write_text(SERVER)
    server = subprocess.Popen(
        [sys.executable, tmp_path / "server.py", state, str(handles_ctrl_c)], text=True, start_new_session=True,
        stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    try:
        assert server.stdout.readline() == f"{state}\n"
        if ending == "kill":
            server.kill()
        else:
            os.killpg(server.pid, signal.SIGINT)
        # the output ends when the last process that can write it has ended
        _, printed = server.communicate(timeout=10)
    finally:
        with suppress(OSError):
            os.killpg(server.pid, signal.SIGKILL)
    if handles_ctrl_c:
        assert (server.returncode, [line for line in printed.splitlines() if "it/s]" not in line and line]) == (0, [])


def test_a_second_ctrl_c_interrupts_the_first():
    """The first one holds the lock while it ends the processes."""
    code = "from equine_webapp.training_processes import end_trainings, processes_lock\nwith processes_lock: end_trainings(2, None)"
    server = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, timeout=20)
    assert server.stderr.endswith("KeyboardInterrupt\n")
