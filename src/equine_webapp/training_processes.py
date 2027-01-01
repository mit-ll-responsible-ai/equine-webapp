# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
"""The processes that train models for the server"""
import logging
import multiprocessing
import os
import signal
import threading
from concurrent.futures import ProcessPoolExecutor
from concurrent.futures.process import BrokenProcessPool
from functools import lru_cache

from tqdm import tqdm

processes_lock = threading.RLock()


@lru_cache
def get_processes():
    """Get the pool of processes. It starts one when a training finds none that is free, and keeps it."""
    server_ends_them = signal.getsignal(signal.SIGINT) is end_trainings
    return ProcessPoolExecutor(
        mp_context=multiprocessing.get_context("spawn"), initializer=prepare_process, initargs=(server_ends_them,)
    )


def prepare_process(server_ends_it):
    """End this process without a message when the server's process ends, and on Ctrl-C unless end_trainings does it.
    Lock progress bars within this process only."""
    def wait_for_server():
        multiprocessing.parent_process().join()
        os._exit(1)

    tqdm.set_lock(threading.RLock())
    threading.Thread(target=wait_for_server, daemon=True).start()
    signal.signal(signal.SIGINT, signal.SIG_IGN if server_ends_it else signal.SIG_DFL)
    if hasattr(signal, "pthread_sigmask"):
        signal.pthread_sigmask(signal.SIG_UNBLOCK, {signal.SIGINT})


def submit(function, *args):
    """Give a function to the pool. If this starts a process, a Ctrl-C reaches it only after prepare_process, where the
    system can hold it back."""
    processes = get_processes()
    if not hasattr(signal, "pthread_sigmask"):
        return processes.submit(function, *args)
    blocked = signal.pthread_sigmask(signal.SIG_BLOCK, {signal.SIGINT})
    try:
        return processes.submit(function, *args)
    finally:
        signal.pthread_sigmask(signal.SIG_SETMASK, blocked)


def run_in_training_process(function, *args):
    """Run a function in a process that runs nothing else meanwhile, and return its result."""
    with processes_lock:
        try:
            training = submit(function, *args)
        except BrokenProcessPool: # a process died while it had nothing to do
            get_processes.cache_clear()
            training = submit(function, *args)
    try:
        return training.result()
    except BrokenProcessPool as error:
        raise RuntimeError(
            "The training stopped before its end and saved no model. If the server's computer ran out of memory, "
            "upload fewer examples or choose smaller hidden layer sizes. If it did not, look for the cause in the server's terminal."
        ) from error


def end_trainings(signal_number, frame):
    """End the training processes, also one that is being started, and then the server, which logs nothing from then on."""
    logging.disable()
    with processes_lock:
        for process in multiprocessing.active_children():
            process.terminate()
    signal.default_int_handler(signal_number, frame)


def end_on_ctrl_c():
    """Let Ctrl-C end the training processes and then the server. Call this before the first training."""
    signal.signal(signal.SIGINT, end_trainings)
