"""The HTTP actions the desktop UI calls, against the recording fake port. No hardware."""

from __future__ import annotations

import json
import threading
import urllib.error
import urllib.request
from unittest import mock

import pytest
import serial

from adapter.server import make_server
from adapter.service import Service
from tests.fake_serial import RecordingSerial

ORIGIN = "http://localhost:1420"


@pytest.fixture
def api(tmp_path):
    RecordingSerial.writes = []
    with mock.patch.object(serial, "Serial", RecordingSerial):
        service = Service(
            waveform_path=tmp_path / "waveforms.json",
            sessions_dir=tmp_path / "sessions",
            sensor_logs_dir=tmp_path / "logs",
            captures_dir=tmp_path / "captures",
        )
        server = make_server(port=0, ports_provider=lambda: [], service=service)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        base = f"http://127.0.0.1:{server.server_port}"

        def call(path, body=None, headers=None):
            data = None if body is None else json.dumps(body).encode()
            request = urllib.request.Request(base + path, data=data)
            if body is not None:
                request.add_header("Content-Type", "application/json")
                request.add_header("Origin", ORIGIN)
            for key, value in (headers or {}).items():
                request.add_header(key, value)
            try:
                with urllib.request.urlopen(request, timeout=20) as response:
                    return response.status, json.loads(response.read())
            except urllib.error.HTTPError as error:
                return error.code, json.loads(error.read())

        try:
            yield call
        finally:
            service.shutdown()
            server.shutdown()
            server.server_close()


def pumps_writes():
    return [w for w in RecordingSerial.writes if w.startswith(("P", "F"))]


def test_other_websites_cannot_drive_the_hardware(api):
    assert api("/api/board/connect", {"port": "COM1"}, {"Origin": "https://example.com"})[0] == 403
    assert api("/api/board/connect", {"port": "COM1"}, {"Host": "attacker.example"})[0] == 403
    assert api("/api/board/connect", {"port": "COM1"}, {"Content-Type": "text/plain"})[0] == 415
    assert api("/api/state")[1]["boards"] == []
    assert RecordingSerial.writes == []


def test_pump_control_through_the_api(api):
    assert api("/api/pump", {"channel": 1, "on": True})[0] == 409  # no board yet
    assert api("/api/board/connect", {"port": "COM1"})[0] == 200
    assert api("/api/pump", {"channel": 1, "on": True}) == (200, {"ok": True})
    board = api("/api/state")[1]["boards"][0]
    assert board["channels"][0]["on"] is True
    assert api("/api/pump/amplitude", {"channel": 1, "value": 999})[0] == 409
    assert api("/api/pump/amplitude", {"channel": 1, "value": 120})[0] == 200
    assert api("/api/stop-all", {})[0] == 200
    assert not any(c["on"] for c in api("/api/state")[1]["boards"][0]["channels"])
    assert pumps_writes()[-2:] == ["P1V120\r\n", "POFF\r\n"]
    assert api("/api/board/disconnect", {"port": "COM1"})[0] == 200
    assert api("/api/state")[1]["boards"] == []


def test_waveform_library_and_session_round_trip(api):
    wave = {"name": "T", "template": "Triangle", "minVpp": 40, "maxVpp": 100, "incrementVpp": 20,
            "stepMs": 100, "cycleMs": 600, "cycles": 1, "frequencyHz": 100}
    status, saved = api("/api/waveforms/save", {"definition": wave})
    assert status == 200, saved
    waveform_id = saved["waveform"]["id"]
    assert waveform_id in [w["id"] for w in api("/api/waveforms")[1]["waveforms"]]
    assert api("/api/waveforms/delete", {"id": waveform_id})[0] == 200

    api("/api/board/connect", {"port": "COM1"})
    api("/api/pump/amplitude", {"channel": 3, "value": 70})
    assert api("/api/session/save", {"name": "../escape"})[0] == 409
    status, reply = api("/api/session/save", {"name": "bench"})
    assert status == 200, reply
    api("/api/pump/amplitude", {"channel": 3, "value": 200})
    status, reply = api("/api/session/load", {"name": "bench"})
    assert status == 200, reply
    channel = api("/api/state")[1]["boards"][0]["channels"][2]
    assert (channel["amplitude"], channel["on"]) == (70, False)

    api("/api/pump", {"channel": 3, "on": True})
    assert api("/api/session/load", {"name": "bench"})[0] == 409  # never while outputs are on


def test_wave_runs_from_the_editor_fields(api):
    api("/api/board/connect", {"port": "COM1"})
    wave = {"name": "T", "template": "Square", "minVpp": 40, "maxVpp": 200, "incrementVpp": 10,
            "stepMs": 100, "cycleMs": 200, "cycles": 50, "frequencyHz": 100}
    assert api("/api/wave/start", {"channel": 3, "definition": wave})[0] == 200
    assert api("/api/pump", {"channel": 3, "on": True})[0] == 409  # the wave owns CH3
    assert api("/api/wave/stop", {"channel": 3})[0] == 200
    end = threading.Event()
    for _ in range(100):
        if api("/api/state")[1]["boards"][0]["channels"][2]["owner"] is None:
            break
        end.wait(0.05)
    assert pumps_writes()[-1] == "P3OFF\r\n"


def test_sensor_logging_writes_a_csv(api, tmp_path):
    api("/api/board/connect", {"port": "COM1"})
    path = tmp_path / "logs" / "run.csv"
    status, reply = api("/api/sensors/logging/start", {"path": str(path), "interval": 0.1})
    assert status == 200, reply
    threading.Event().wait(1.0)
    assert api("/api/sensors/logging/stop", {})[0] == 200
    assert len(path.read_text(encoding="utf-8-sig").splitlines()) > 1
    board = api("/api/state")[1]["boards"][0]
    assert board["sensors"]
