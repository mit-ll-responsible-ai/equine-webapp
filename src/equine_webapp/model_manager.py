# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT

import os
import threading
from typing import Any, Callable, Dict, Tuple

MAX_MODELS = 2


class ModelManager:
    """
    Thread-safe cache of the MAX_MODELS loaded models that were used last. It loads a model again when its file changes.
    """

    def __init__(self):
        self._lock = threading.Lock()
        # the version of each model file that was loaded, and the model; the one used last is at the end
        self._models: Dict[str, Tuple[Tuple[int, int, int], Any]] = {}
        self._model_locks: Dict[str, threading.Lock] = {}

    def get_model(self, model_path: str, load_function: Callable[[str], Any]) -> Any:
        """
        Get a model by path. Loads if its file is not already cached or has changed.

        Args:
            model_path: Path to the model file
            load_function: Function to load the model (takes model_path as argument)

        Returns:
            The loaded model
        """
        with self._lock:
            model_lock = self._model_locks.setdefault(model_path, threading.Lock())

        # Load the model (thread-safe per model path)
        with model_lock:
            file_stat = os.stat(model_path)
            version = (file_stat.st_mtime_ns, file_stat.st_size, file_stat.st_ino)

            with self._lock:
                entry = self._models.pop(model_path, None)
                for path in list(self._models)[:1 - MAX_MODELS]:
                    del self._models[path]
            if entry is None or entry[0] != version:
                entry = (version, load_function(model_path))
            with self._lock:
                self._models[model_path] = entry
                for path in list(self._models)[:-MAX_MODELS]:
                    del self._models[path]

            return entry[1]


# Shared by the whole process
model_manager = ModelManager()
