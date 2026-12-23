"""Live sensor readings and CSV logging for the connected board.

Follows ui/pages/Sensors.py of the legacy app: the same detection rule, status texts and
AsyncCsvLogger calls. History is kept by backend.sensor_data_hub.SensorDataHub.
"""

from __future__ import annotations

import time
from functools import partial
from pathlib import Path
from threading import RLock

from backend.csv_logger import AsyncCsvLogger, LogSample
from backend.protocol import SENSORS
from backend.sensor_data_hub import SensorDataHub


class _Feed:
    """Reading state of one board, as the legacy Sensors page tracked it."""

    def __init__(self, connection, port: str) -> None:
        self.connection = connection
        self.port = port
        self.status = "Starting liquid-flow stream…"
        self.valid_samples = 0
        self.detected: set[str] = set()
        self.last_sample_at: float | None = None
        self.volume: dict[str, float] = {}
        self.callback = None


class SensorService:
    def __init__(self) -> None:
        self.hub = SensorDataHub()
        self._lock = RLock()
        self._feeds: dict[str, _Feed] = {}
        self._logger: AsyncCsvLogger | None = None

    # -- boards --------------------------------------------------------------

    def attach(self, connection, port: str) -> None:
        feed = _Feed(connection, port)
        feed.callback = partial(self._on_event, feed)
        with self._lock:
            self._feeds[port] = feed
        self._sync_hub()
        connection.subscribe_events(feed.callback)

    def detach(self, port: str) -> None:
        with self._lock:
            feed = self._feeds.pop(port, None)
        if feed is None:
            return
        feed.connection.unsubscribe_events(feed.callback)
        self._sync_hub()

    def _sync_hub(self) -> None:
        with self._lock:
            boards = [{"connection": f.connection, "port": f.port} for f in self._feeds.values()]
        self.hub.set_connected_boards(boards)

    # -- events (runs on the serial thread: keep fast) ------------------------

    def _on_event(self, feed: _Feed, event) -> None:
        with self._lock:
            if event.kind == "state" and event.message:
                feed.status = event.message
            elif event.kind == "error":
                feed.status = f"Sensor error: {event.message or 'serial read failed'}"
            elif event.kind == "sensor_retry":
                feed.status = "Sensor not detected — retrying…"
                self._lose_flow_sensor(feed)
            elif event.kind == "diagnostic" and event.message:
                feed.status = "Sensor bus error — retrying…"
                self._lose_flow_sensor(feed)
            sample = event.sample
            if sample is None:
                return
            feed.valid_samples += 1
            detected = feed.valid_samples >= 2
            feed.status = (
                "Liquid-flow sensor connected" if detected else "Checking sensor — validating data…"
            )
            if detected:
                feed.detected.add(sample.sensor_id)
            feed.last_sample_at = time.monotonic()
            if sample.accumulated_volume_ul is not None:
                feed.volume[sample.sensor_id] = float(sample.accumulated_volume_ul)
            logger = self._logger
            definition = SENSORS.get(sample.sensor_id)
            if logger is None or definition is None:
                return
            logger.submit(LogSample(
                timestamp=sample.timestamp.astimezone().replace(tzinfo=None),
                board_id=feed.port,
                sensor_id=sample.sensor_id,
                sensor_type=definition.label,
                value=float(sample.value),
                precision=definition.precision,
                unit=definition.unit,
                accumulated_volume_ul=sample.accumulated_volume_ul,
                raw_line=sample.raw_line,
                raw_value_ml_min=sample.raw_value_ml_min,
            ))

    @staticmethod
    def _lose_flow_sensor(feed: _Feed) -> None:
        feed.valid_samples = 0
        feed.detected.discard("liquid_flow")

    # -- logging -------------------------------------------------------------

    def start_logging(self, path_text: str, interval_seconds: float) -> Path:
        path_text = path_text.strip()
        if not path_text:
            raise ValueError("Choose a CSV file.")
        path = Path(path_text).expanduser()
        if path.suffix.lower() != ".csv":
            path = path.with_suffix(".csv")
        with self._lock:
            if self._logger is not None:
                raise ValueError("Logging is already running.")
            if not self._feeds:
                raise ValueError("Connect a board first.")
            labels = tuple(
                f"{feed.port} - {SENSORS[s].label.replace(' ', '')}"
                for feed in self._feeds.values()
                for s in SENSORS if s in feed.detected
            )
            logger = AsyncCsvLogger(path, float(interval_seconds), labels)
            logger.start()
            self._logger = logger
        return path

    def stop_logging(self) -> None:
        with self._lock:
            logger, self._logger = self._logger, None
        if logger is not None:
            logger.stop()

    @property
    def is_logging(self) -> bool:
        return self._logger is not None

    # -- state ---------------------------------------------------------------

    def board_snapshot(self, port: str) -> dict:
        with self._lock:
            feed = self._feeds.get(port)
            if feed is None:
                return {"status": "", "detected": [], "latest": {}, "volumeUl": {}}
            status = feed.status
            if feed.last_sample_at is not None and time.monotonic() - feed.last_sample_at >= 5.0:
                status = "Signal paused — reconnecting sensor stream…"
            detected = sorted(feed.detected)
            volume = dict(feed.volume)
        latest = {}
        for sensor_id in SENSORS:
            value = self.hub.latest(port, sensor_id)
            if value is not None:
                latest[sensor_id] = value
        return {"status": status, "detected": detected, "latest": latest, "volumeUl": volume}

    def logging_snapshot(self) -> dict | None:
        logger = self._logger
        if logger is None:
            return None
        return {
            "path": str(logger.path),
            "status": logger.status,
            "error": logger.error,
            "dropped": logger.dropped_samples,
        }

    def history(self, port: str, sensor_id: str, since: float = 0.0) -> list[list[float]]:
        """[unix seconds, value] pairs newer than `since`."""
        values, times = self.hub.snapshot(port, sensor_id)
        points = [[t.timestamp(), v] for v, t in zip(values, times)]
        return [p for p in points if p[0] > since]
