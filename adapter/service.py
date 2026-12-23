"""The application state behind the HTTP API: boards, sensors, waves, camera, analytics, sessions.

It owns what app.py owned in the legacy PyQt program. Hardware and file formats stay in backend/.
"""

from __future__ import annotations

import copy
import os
import re
from collections import deque
from dataclasses import replace
from datetime import datetime
from pathlib import Path
from threading import RLock

from backend.application_paths import CAPTURES_DIR, SENSOR_LOGS_DIR, SESSIONS_DIR, WAVEFORM_LIBRARY_PATH
from backend.session_manager import (
    SCHEMA_VERSION,
    SessionError,
    SessionManager,
    create_default_session,
)
from backend.session_runtime import apply_board_profile, build_board_profile, find_profile_for_board
from backend.waveform_engine import WaveformDefinition, timing_samples_per_cycle
from backend.waveform_library import WaveformLibrary

from .analytics import AnalyticsController
from .board_session import BoardSession, BoardSessionError, driver_layout
from .camera import CameraController
from .sensors import SensorService

# UI names of the WaveformDefinition fields.
WAVE_FIELDS = {
    "minVpp": "min_vpp",
    "maxVpp": "max_vpp",
    "incrementVpp": "increment_vpp",
    "stepMs": "step_duration_ms",
    "cycleMs": "cycle_duration_ms",
    "cycles": "cycles",
    "frequencyHz": "driver_frequency_hz",
}


def definition_from_json(data: dict, waveform_id: str = "draft") -> WaveformDefinition:
    definition = WaveformDefinition(
        id=str(data.get("id") or waveform_id),
        name=str(data["name"]).strip(),
        template=str(data["template"]),
        **{field: int(data[key]) for key, field in WAVE_FIELDS.items()},
    )
    # The legacy editor showed, and saved, the sample count that follows from the timing.
    return replace(definition, samples_per_cycle=max(1, timing_samples_per_cycle(definition)))


def definition_to_json(definition: WaveformDefinition) -> dict:
    return {
        "id": definition.id,
        "name": definition.name,
        "template": definition.template,
        **{key: getattr(definition, field) for key, field in WAVE_FIELDS.items()},
    }


class Service:
    def __init__(
        self,
        *,
        waveform_path: Path = WAVEFORM_LIBRARY_PATH,
        sessions_dir: Path = SESSIONS_DIR,
        sensor_logs_dir: Path = SENSOR_LOGS_DIR,
        captures_dir: Path = CAPTURES_DIR,
        camera: CameraController | None = None,
        analytics: AnalyticsController | None = None,
    ) -> None:
        self.sessions_dir = Path(sessions_dir)
        self.sensor_logs_dir = Path(sensor_logs_dir)
        self.captures_dir = Path(captures_dir)
        self.boards: dict[str, BoardSession] = {}
        self.active_port: str | None = None
        self._board_names: dict[str, str] = {}
        self._lock = RLock()  # board registry, sessions and the waveform library
        self.sensors = SensorService()
        self.camera = camera or CameraController(captures_dir=self.captures_dir)
        self.analytics = analytics or AnalyticsController(captures_dir=self.captures_dir)
        self.waveforms = WaveformLibrary(waveform_path)
        self.session_manager = SessionManager()
        self._activity: deque = deque(maxlen=50)
        self.alert: str | None = None  # a failed shutdown, shown by the UI

    def log(self, text: str) -> None:
        self._activity.appendleft({"at": datetime.now().strftime("%H:%M:%S"), "text": text})

    # -- boards --------------------------------------------------------------

    def board(self, port: str | None = None) -> BoardSession:
        session = self.boards.get(port or self.active_port or "")
        if session is None:
            raise BoardSessionError("No board is connected.")
        return session

    def connect(self, port: str) -> None:
        with self._lock:
            if port in self.boards:
                self.active_port = port
                return
            name = self._board_names.setdefault(port, f"MB{len(self._board_names) + 1}")
            session = BoardSession(port, name)
            # A loaded session may hold settings for this port. RAM only; every channel stays OFF.
            self._apply_profile(session)
            session.open()
            self.boards[port] = session
            self.active_port = port
            self.sensors.attach(session.connection, port)
        self.log(f"Connected {name} on {port}")

    def disconnect(self, port: str) -> None:
        with self._lock:
            session = self.board(port)
            connection = session.connection
            session.close()  # raises and keeps the board when POFF is not acknowledged
            assert connection is not None
            self.sensors.detach(port)
            del self.boards[port]
            if self.active_port == port:
                self.active_port = next(iter(self.boards), None)
        self.log(f"Disconnected {session.name} from {port}")

    def select(self, port: str) -> None:
        with self._lock:
            session = self.board(port)
            self.active_port = port
        self.log(f"Selected {session.name}")

    def rename(self, port: str, name: str) -> None:
        name = name.strip()[:40]
        if not name:
            raise ValueError("Enter a board name.")
        with self._lock:
            session = self.board(port)
            if any(b.name.casefold() == name.casefold() for p, b in self.boards.items() if p != port):
                raise ValueError("Another board already has this name.")
            session.name = self._board_names[port] = name

    def stop_all(self) -> str:
        """Stop every connected board. Returns the reasons any board did not confirm."""
        errors = []
        for session in list(self.boards.values()):
            try:
                error = session.stop_all()
            except Exception as exc:  # one failing board must not keep the others running
                error = str(exc)
            if error:
                errors.append(f"{session.name}: {error}")
        self.log("Stop all failed" if errors else "Stopped all outputs")
        return " ".join(errors)

    # -- waveform library ----------------------------------------------------

    def waveform_list(self) -> list[dict]:
        return [definition_to_json(item) for item in self.waveforms.items]

    def waveform_save(self, data: dict) -> dict:
        with self._lock:
            known = data.get("id") and self.waveforms.get(str(data["id"]))
            new_id = str(data["id"]) if known else self.waveforms.new_definition().id
            definition = definition_from_json({**data, "id": new_id})
            return definition_to_json(self.waveforms.save(definition))

    def waveform_delete(self, waveform_id: str) -> None:
        with self._lock:
            if not self.waveforms.delete(waveform_id):
                raise ValueError("That waveform is not in the library.")

    # -- sessions ------------------------------------------------------------

    def _require_idle(self) -> None:
        """app.py _session_runtime_is_idle()."""
        if self.sensors.is_logging:
            raise ValueError("Stop sensor logging first.")
        if self.camera.is_running:
            raise ValueError("Stop the camera or recording first.")
        if not all(board.is_idle() for board in self.boards.values()):
            raise ValueError("Turn off all pumps and waveforms first.")

    def session_files(self) -> list[str]:
        if not self.sessions_dir.is_dir():
            return []
        return sorted(path.stem for path in self.sessions_dir.glob("*.json"))

    def _session_path(self, name: str) -> Path:
        name = name.strip()
        if name.lower().endswith(".json"):
            name = name[:-5]
        # A file name only: the UI cannot write outside the sessions folder.
        if not name or not re.fullmatch(r"[\w\- .()]{1,80}", name) or name.startswith("."):
            raise ValueError("Use letters, numbers, spaces, - _ . ( ) in the session name.")
        return self.sessions_dir / f"{name}.json"

    def session_save(self, name: str, ui_state: dict) -> str:
        with self._lock:
            self._require_idle()
            target = self._session_path(name)
            session = copy.deepcopy(self.session_manager.current_session)
            if not isinstance(session, dict) or session.get("schema_version") != SCHEMA_VERSION:
                session = create_default_session()
            for board in self.boards.values():
                board.sync_frequencies()
            session["board_profiles"] = [
                build_board_profile({
                    "name": b.name, "port": b.port, "firmware": b.firmware, "drivers": b.drivers,
                })
                for b in self.boards.values()
            ]
            state = session.setdefault("ui_state", {})
            for key in ("page_index", "sensors", "wave"):
                if key in ui_state:
                    state[key] = ui_state[key]
            settings = self.camera.settings
            state["camera"] = {
                "resolution": list(settings["resolution"]),
                "fps": settings["fps"],
                "auto_exposure": settings["autoExposure"],
                "exposure_percent": settings["exposure"],
                "brightness_percent": settings["brightness"],
                "led_enabled": settings["led"],
            }
            sensors = state.get("sensors") or {}
            try:
                rate = float(str(sensors.get("sample_rate", "1 sec")).split()[0])
            except (TypeError, ValueError, IndexError):
                rate = 1.0
            log_path = sensors.get("log_path", "")
            session["logging"] = {
                "directory": str(Path(log_path).expanduser().parent) if log_path else "",
                "sample_rate_seconds": rate,
            }
            session["session"]["name"] = target.stem
            self.sessions_dir.mkdir(parents=True, exist_ok=True)
            self.session_manager.current_session = session
            self.session_manager.mark_dirty()
            self.session_manager.save(target)
        self.log(f"Saved session {target.stem}")
        return target.stem

    def session_load(self, name: str) -> dict:
        with self._lock:
            self._require_idle()
            result = self.session_manager.load(self._session_path(name))
            warnings = list(result.warnings)
            for board in self.boards.values():
                warnings.extend(self._apply_profile(board))
                board.pump_control.seed_driver_frequencies(
                    {d["driver_index"]: int(d["frequency"]) for d in board.drivers}
                )
            state = result.session.get("ui_state", {})
            camera = state.get("camera") or {}
            changes = {}
            for source, target in (("resolution", "resolution"), ("fps", "fps"),
                                   ("auto_exposure", "autoExposure"), ("exposure_percent", "exposure"),
                                   ("brightness_percent", "brightness"), ("led_enabled", "led")):
                if source in camera:
                    changes[target] = camera[source]
            try:
                self.camera.update_settings(changes)  # camera is stopped: nothing is written
            except (TypeError, ValueError):
                warnings.append("Ignored unreadable camera settings.")
        self.log(f"Loaded session {result.path.stem}")
        return {"uiState": state, "warnings": list(dict.fromkeys(str(w) for w in warnings if w))}

    def _apply_profile(self, board: BoardSession) -> list[str]:
        live = {"name": board.name, "port": board.port, "drivers": board.drivers}
        profiles = self.session_manager.current_session.get("board_profiles", [])
        profile = find_profile_for_board(profiles, live)
        return [] if profile is None else list(apply_board_profile(profile, live))

    # -- folders -------------------------------------------------------------

    def open_folder(self, which: str) -> str:
        folders = {"captures": self.captures_dir, "logs": self.sensor_logs_dir, "sessions": self.sessions_dir}
        folder = folders.get(which)
        if folder is None:
            raise ValueError("Unknown folder.")
        folder.mkdir(parents=True, exist_ok=True)
        os.startfile(folder)  # type: ignore[attr-defined]  # Windows, like the app itself
        return str(folder)

    # -- state ---------------------------------------------------------------

    def state(self) -> dict:
        boards = []
        for session in list(self.boards.values()):
            try:
                boards.append({**session.snapshot(), "sensors": self.sensors.board_snapshot(session.port)})
            except (BoardSessionError, AttributeError):
                continue  # disconnected while we were reading
        return {
            "boards": boards,
            "activePort": self.active_port,
            "layout": driver_layout(),
            "logging": self.sensors.logging_snapshot(),
            "defaultLogPath": str(self.sensor_logs_dir / "log_data.csv"),
            "sessions": self.session_files(),
            "session": self.session_manager.session_path.stem if self.session_manager.session_path else None,
            "activity": list(self._activity),
            "alert": self.alert,
        }

    # -- shutdown ------------------------------------------------------------

    def shutdown(self) -> str:
        """app.py close_all_connections(): leave every board in a safe state, then stop workers.

        Pumps go first: stopping a camera can take seconds. Returns the reasons any board did
        not confirm, or "".
        """
        errors = []
        for port in list(self.boards):
            try:
                self.disconnect(port)
            except Exception as exc:
                errors.append(f"{port}: {exc}")
        self.sensors.stop_logging()
        self.analytics.shutdown()
        self.camera.stop()
        self.alert = f"Outputs may still be on. {' '.join(errors)}" if errors else None
        if self.alert:
            self.log(self.alert)
            print(self.alert)
        return self.alert or ""


__all__ = ["Service", "SessionError", "definition_from_json", "definition_to_json"]
