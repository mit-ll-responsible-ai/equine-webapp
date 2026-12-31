# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
import runpy
from pathlib import Path

import pytest

import equine_webapp


@pytest.mark.parametrize("arguments, host", [([], "127.0.0.1"), (["--host", "0.0.0.0"], "0.0.0.0")])
def test_other_machines_reach_the_server_only_if_asked(monkeypatch, capsys, arguments, host):
    served = {}
    monkeypatch.setattr("waitress.serve", lambda app, **kwargs: served.update(kwargs))
    monkeypatch.setattr("equine_webapp.training_processes.end_on_ctrl_c", lambda: served.update(ends_on_ctrl_c=True))
    monkeypatch.setattr("sys.argv", ["equine-webapp", *arguments])
    equine_webapp.main()
    assert served == {"ends_on_ctrl_c": True, "host": host, "max_request_body_size": 16 * 2**30, "port": 8080}
    assert f"{host}:8080" in capsys.readouterr().out


def test_a_training_process_of_the_development_server_does_not_load_the_app():
    # run the file as multiprocessing does in a process that it starts
    names = runpy.run_path(str(Path(__file__).parents[3] / "start_dev_server.py"), run_name="__mp_main__")
    assert "start_dev_server" not in names
