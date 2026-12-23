"""Byte parity between the adapter's BoardSession and the legacy PyQt app.

tests/golden/legacy_scenario.json was recorded by running the last PyQt version of
app.py against tests/fake_serial.py. This test runs the same user actions through
adapter/board_session.py and requires the same bytes in the same order, and the same
channel state after each action. It needs no hardware and no Qt.

It proves the same commands go out. It does not prove that a board obeys them.
"""

from __future__ import annotations

import json
import time
from pathlib import Path
from unittest import mock

import pytest
import serial

from adapter.board_session import BoardSession
from backend.waveform_engine import WaveformDefinition
from tests.fake_serial import SCENARIO, RecordingSerial, definition_fields

GOLDEN = Path(__file__).parent / "golden" / "legacy_scenario.json"


def wait(predicate, seconds: float = 20.0) -> None:
    end = time.monotonic() + seconds
    while not predicate():
        assert time.monotonic() < end, "timed out"
        time.sleep(0.01)


def perform(session: BoardSession, action: list) -> None:
    kind, *args = action
    if kind == "start":
        assert session.start_manual(args[0]).success
    elif kind == "stop":
        assert session.stop_manual(args[0]).success
    elif kind == "amplitude":
        assert session.set_amplitude(*args) == ""
    elif kind == "frequency":
        assert session.set_frequency(*args) == ""
    elif kind == "waveform":
        session.set_waveform(*args)  # refused while a channel is owned: the bytes tell
    elif kind == "stop_all":
        assert session.stop_all() == ""
    elif kind in ("wave_run", "wave_start"):
        definition, number = args
        session.start_wave(WaveformDefinition(id="draft", **definition_fields(definition)), number)
        if kind == "wave_run":
            wait(lambda: session.owner_kind(number) is None)
        else:
            wait(lambda: session.wave_execution.state(number).current_step >= 1)
    elif kind == "wave_stop":
        session.stop_wave(args[0])
        wait(lambda: session.owner_kind(args[0]) is None)
    elif kind == "disconnect":
        session.close()
    else:
        raise AssertionError(kind)


@pytest.fixture
def recording_serial():
    RecordingSerial.writes = []
    with mock.patch.object(serial, "Serial", RecordingSerial):
        yield RecordingSerial


def test_golden_matches_the_scenario_in_use():
    golden = json.loads(GOLDEN.read_text(encoding="utf-8"))
    assert [step["action"] for step in golden["steps"]] == SCENARIO
    assert golden["messages"] == []


def test_every_action_writes_the_legacy_bytes(recording_serial):
    golden = json.loads(GOLDEN.read_text(encoding="utf-8"))
    writes = recording_serial.writes

    session = BoardSession("COM1")
    session.open()
    session.wait_for_initializer()
    time.sleep(0.3)
    assert writes == golden["connect_writes"]

    for step in golden["steps"]:
        before = len(writes)
        perform(session, step["action"])
        time.sleep(0.1)
        assert writes[before:] == step["writes"], step["action"]
        if step["channels"]:
            actual = {
                str(c["channel"]): [bool(c["enabled"]), int(c["amplitude"])]
                for d in session.drivers for c in d["channels"]
            }
            assert actual == step["channels"], step["action"]

    assert writes == golden["writes"]
