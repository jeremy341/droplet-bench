"""Stop all, disconnect and window close must not leave a pump running."""

import threading

import pytest

from adapter.analytics import AnalyticsController
from adapter.board_session import BoardSession
from adapter.service import Service
from tests.fake_serial import RecordingSerial


class SlowStartSerial(RecordingSerial):
    """Holds back the reply to the first frequency write, so a start stays in flight."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.started = threading.Event()
        self.release = threading.Event()
        self.hold = True

    def write(self, payload):
        if payload.startswith(b"F0") and self.hold:
            self.hold = False
            self.started.set()
            threading.Timer(0.4, lambda: super(SlowStartSerial, self).write(payload)).start()
            return len(payload)
        return super().write(payload)


@pytest.fixture
def slow_board(monkeypatch):
    ports = []

    def make(*args, **kwargs):
        ports.append(SlowStartSerial(*args, **kwargs))
        return ports[-1]

    monkeypatch.setattr("serial.Serial", make)
    monkeypatch.setattr(RecordingSerial, "writes", [])
    session = BoardSession("COM1")
    session.open()
    session.wait_for_initializer()
    yield session, ports[0]
    session.close()


@pytest.mark.parametrize("action", ["stop_all", "close"])
def test_nothing_switches_on_after_stop_or_disconnect_during_a_start(slow_board, action):
    session, port = slow_board
    start = threading.Thread(target=session.start_manual, args=(1,))
    start.start()
    assert port.started.wait(2)
    getattr(session, action)()
    start.join(5)
    writes = list(port.writes)
    last_on = max(i for i, w in enumerate(writes) if w.startswith("P1ON"))
    assert any(w.startswith("POFF") for w in writes[last_on + 1:])
    assert action == "close" or session.is_idle()  # a closed session is thrown away


def test_shutdown_reports_a_board_that_did_not_confirm(tmp_path, monkeypatch):
    service = Service(
        waveform_path=tmp_path / "w.json", sessions_dir=tmp_path, sensor_logs_dir=tmp_path,
        captures_dir=tmp_path, analytics=AnalyticsController(
            analytics_dir=tmp_path, settings_path=tmp_path / "a.json", export_dir=tmp_path,
            captures_dir=tmp_path))

    def refuse(port):
        raise RuntimeError("The board did not acknowledge POFF.")

    service.boards["COM1"] = object()
    monkeypatch.setattr(service, "disconnect", refuse)
    assert "did not acknowledge" in service.shutdown()
    assert service.alert
