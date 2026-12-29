# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
import pytest

import equine_webapp


@pytest.mark.parametrize("arguments, host", [([], "127.0.0.1"), (["--host", "0.0.0.0"], "0.0.0.0")])
def test_other_machines_reach_the_server_only_if_asked(monkeypatch, capsys, arguments, host):
    served = {}
    monkeypatch.setattr("waitress.serve", lambda app, **kwargs: served.update(kwargs))
    monkeypatch.setattr("sys.argv", ["equine-webapp", *arguments])
    equine_webapp.main()
    assert served == {"host": host, "port": 8080}
    assert f"{host}:8080" in capsys.readouterr().out
