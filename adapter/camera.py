"""Microscope preview, controls, photos and recording without Qt.

The capture loop, the property queue and the MP4 writer are ports of CameraWorker and
RecorderWorker in the legacy ui/pages/Camera.py. Device access stays in backend.camera_service.
"""

from __future__ import annotations

import queue
import threading
import time
from datetime import datetime
from pathlib import Path

from backend.application_paths import CAPTURES_DIR
from backend.camera_profiles import CameraProfileBuilder, CameraProfileStore
from backend.camera_service import (
    AM4113T_VIDEO_MODES,
    HARDWARE_EXPOSURE_MAX_RAW,
    OpenCVCamera,
    enumerate_cameras,
    practical_exposure_max,
)

try:
    import cv2
except ImportError:  # the camera is optional
    cv2 = None

DEFAULT_SETTINGS = {
    "resolution": [1280, 1024],
    "fps": 10,
    "autoExposure": True,
    "exposure": 50,
    "brightness": 50,
    "led": True,
}


class Recorder(threading.Thread):
    """MP4 writer that keeps the wall-clock duration even when frames are dropped."""

    def __init__(self, path: Path, fps: float, size: tuple[int, int], queue_size: int = 6):
        super().__init__(name="camera-recorder", daemon=True)
        self.path = Path(path)
        self.fps = max(1.0, float(fps))
        self.size = (int(size[0]), int(size[1]))
        self.frames: queue.Queue = queue.Queue(maxsize=max(2, int(queue_size)))
        self._stop_requested = threading.Event()
        self._stop_timestamp: float | None = None
        self._start_timestamp: float | None = None
        self.dropped_frames = 0
        self.error: str | None = None

    def enqueue(self, frame, timestamp: float) -> None:
        if self._stop_requested.is_set():
            return
        if self._start_timestamp is None:
            self._start_timestamp = timestamp
        item = (timestamp, frame)
        try:
            self.frames.put_nowait(item)
        except queue.Full:
            try:
                self.frames.get_nowait()
            except queue.Empty:
                pass
            self.dropped_frames += 1
            try:
                self.frames.put_nowait(item)
            except queue.Full:
                self.dropped_frames += 1

    def request_stop(self) -> None:
        if self._stop_timestamp is None:
            self._stop_timestamp = time.monotonic()
        self._stop_requested.set()

    def run(self) -> None:
        writer = None
        first = None
        last_frame = None
        last_index = -1
        try:
            writer = cv2.VideoWriter(
                str(self.path), cv2.VideoWriter_fourcc(*"mp4v"), self.fps, self.size
            )
            if not writer.isOpened():
                raise RuntimeError("Could not start the MP4 encoder")
            while not self._stop_requested.is_set() or not self.frames.empty():
                try:
                    captured_at, frame = self.frames.get(timeout=0.10)
                except queue.Empty:
                    continue
                if frame is None or frame.shape[1::-1] != self.size:
                    self.dropped_frames += 1
                    continue
                if first is None:
                    first = self._start_timestamp
                    index = max(0, int((captured_at - first) * self.fps + 0.5))
                    for _ in range(index + 1):
                        writer.write(frame)
                    last_frame, last_index = frame, index
                    continue
                index = max(0, int(max(0.0, captured_at - first) * self.fps + 0.5))
                if index <= last_index:
                    last_frame = frame
                    continue
                while last_index + 1 < index:
                    writer.write(last_frame)
                    last_index += 1
                writer.write(frame)
                last_frame, last_index = frame, index
            if first is not None and last_frame is not None and self._stop_timestamp is not None:
                target = max(0, int(max(0.0, self._stop_timestamp - first) * self.fps + 0.5) - 1)
                while last_index < target:
                    writer.write(last_frame)
                    last_index += 1
        except Exception as exc:
            self.error = str(exc)
        finally:
            self._stop_requested.set()
            if writer is not None:
                writer.release()


class CameraController:
    def __init__(self, camera: OpenCVCamera | None = None, captures_dir: Path = CAPTURES_DIR,
                 profile_store: CameraProfileStore | None = None) -> None:
        self.camera = camera or OpenCVCamera()
        self.captures_dir = Path(captures_dir)
        self._profile_store = profile_store
        self.settings = {**DEFAULT_SETTINGS, "resolution": list(DEFAULT_SETTINGS["resolution"])}
        self.devices: list = []
        self._device_index: int | None = None
        self._lock = threading.RLock()  # start/stop/record
        self._pending_lock = threading.Lock()
        self._pending_properties: dict[str, float] = {}
        self._pending_mode: tuple[int, int, int] | None = None
        self._thread: threading.Thread | None = None
        self._running = False
        self._frame_ready = threading.Condition()
        self._sequence = 0
        self._recorder: Recorder | None = None
        self._profile: CameraProfileBuilder | None = None
        self._live_fps = 0.0
        self._error = ""
        self._control_error = ""
        self.last_capture: str | None = None

    @property
    def is_running(self) -> bool:
        return self._running

    # -- devices and lifecycle -----------------------------------------------

    def refresh_devices(self) -> list[dict]:
        self.devices = list(enumerate_cameras(probe_video=False))
        return self.device_list()

    def device_list(self) -> list[dict]:
        return [{"index": d.index, "label": d.label} for d in self.devices]

    def start(self, index: int) -> None:
        if cv2 is None:
            raise RuntimeError("OpenCV is not installed.")
        with self._lock:
            if self._running:
                return
            self.stop()
            device = next((d for d in self.devices if d.index == index), None)
            width, height = self.settings["resolution"]
            fps = self.settings["fps"]
            try:
                self.camera.open(
                    index, width, height, fps,
                    sdk_index=device.sdk_index if device else None,
                    device_name=device.label if device else None,
                    device_id=device.device_id if device else None,
                    sdk_config=device.sdk_config if device else None,
                )
            except Exception:
                self.camera.close()
                raise
            self._device_index = index
            self._error = ""
            self._control_error = ""
            self._profile = None
            if self.camera.initial_brightness_percent is not None:
                self.settings["brightness"] = self.camera.initial_brightness_percent
            if self.camera.initial_exposure_percent is not None:
                self.settings["exposure"] = self.camera.initial_exposure_percent
            with self._pending_lock:
                self._pending_mode = None
                self._pending_properties = {"autoExposure": float(self.settings["autoExposure"])}
                capabilities = self.camera.capabilities
                if capabilities is not None and capabilities.led_supported:
                    self._pending_properties["led"] = float(self.settings["led"])
            self._running = True
            self._thread = threading.Thread(target=self._run, name="camera-capture", daemon=True)
            self._thread.start()

    def stop(self) -> None:
        with self._lock:
            self.stop_recording()
            self._running = False
            thread, self._thread = self._thread, None
            if thread is not None:
                thread.join(timeout=3.0)
                self.camera.close()
            self.camera.clear_latest_frame()
            self._live_fps = 0.0
            with self._frame_ready:
                self._frame_ready.notify_all()

    # -- settings ------------------------------------------------------------

    def update_settings(self, changes: dict) -> None:
        """Store preferences and queue the matching camera writes (never block on the driver)."""
        with self._lock:
            mode_changed = False
            if "resolution" in changes or "fps" in changes:
                width, height = changes.get("resolution", self.settings["resolution"])
                options = AM4113T_VIDEO_MODES.get((int(width), int(height)))
                if options is None:
                    raise ValueError("Unsupported resolution.")
                fps = int(changes.get("fps", self.settings["fps"]))
                if fps not in options:
                    fps = options[-1]
                mode = [int(width), int(height)]
                mode_changed = mode != self.settings["resolution"] or fps != self.settings["fps"]
                self.settings["resolution"], self.settings["fps"] = mode, fps
            for key in ("autoExposure", "led"):
                if key in changes:
                    self.settings[key] = bool(changes[key])
            for key in ("exposure", "brightness"):
                if key in changes:
                    self.settings[key] = max(0, min(100, int(changes[key])))
            if not self._running:
                return
            if mode_changed:
                self.stop_recording()
                width, height = self.settings["resolution"]
                with self._pending_lock:
                    self._pending_mode = (width, height, self.settings["fps"])
            with self._pending_lock:
                if "autoExposure" in changes or mode_changed:
                    self._pending_properties["autoExposure"] = float(self.settings["autoExposure"])
                if "brightness" in changes:
                    self._pending_properties["brightness"] = float(self.settings["brightness"])
                if "exposure" in changes and not self.settings["autoExposure"]:
                    self._pending_properties["exposure"] = float(self.settings["exposure"])
                if "led" in changes:
                    self._pending_properties["led"] = float(self.settings["led"])

    # -- capture loop --------------------------------------------------------

    def _profile_builder(self) -> CameraProfileBuilder:
        capabilities = self.camera.capabilities
        device_id = str(capabilities.device_id if capabilities and capabilities.device_id
                        else f"opencv-index-{self.camera.device_index}")
        if self._profile is None or self._profile.device_id != device_id:
            low = capabilities.exposure_raw_min if capabilities and capabilities.exposure_raw_min > 0 else 1
            high = (capabilities.exposure_raw_max
                    if capabilities and capabilities.exposure_raw_max > low else HARDWARE_EXPOSURE_MAX_RAW)
            if self._profile_store is None:
                self._profile_store = CameraProfileStore()
            self._profile = CameraProfileBuilder(
                self._profile_store,
                device_id=device_id,
                camera_name=capabilities.camera_name if capabilities else "Camera",
                hardware_min=low,
                hardware_max=high,
                practical_max=practical_exposure_max(low, high),
            )
        return self._profile

    def _apply_pending(self) -> int:
        """Apply queued mode and property writes. Returns the number of frames to discard."""
        with self._pending_lock:
            mode, self._pending_mode = self._pending_mode, None
            pending, self._pending_properties = self._pending_properties, {}
        discard = 0
        if mode is not None:
            self.camera.clear_latest_frame()
            self.camera.set_video_mode(*mode)
            self.camera._manual_exposure = None  # the legacy worker does the same after a mode change
            discard = 2
        # Exposure mode must be applied before an exposure value.
        for key in ("autoExposure", "brightness", "exposure", "led"):
            if key not in pending:
                continue
            value = pending[key]
            if key == "led":
                result = self.camera.set_led_enabled(bool(value))
            elif key == "autoExposure":
                result = self.camera.set_auto_exposure(bool(value))
                frozen = self.camera.current_exposure_percent
                if result.supported and not value and frozen is not None:
                    self.settings["exposure"] = frozen
            elif key == "brightness":
                result = self.camera.set_brightness_percent(value)
            else:
                result = self.camera.set_exposure(value, readback=True)
                width, height = self.settings["resolution"]
                try:
                    self._profile_builder().record_exposure_readback(
                        width, height, self.settings["fps"], value, result.applied,
                        verified=bool(result.supported and result.applied is not None),
                    )
                except (OSError, ValueError):
                    pass
            self._control_error = "" if result.supported else result.message
            if key == "led" and not result.supported:
                self.settings["led"] = not bool(value)
        return discard

    def _run(self) -> None:
        discard = 0
        deadline = 0.0
        window_start, frames = time.monotonic(), 0
        try:
            while self._running:
                discard = max(discard, self._apply_pending())
                interval = 1.0 / max(1, self.settings["fps"])
                delay = deadline - time.monotonic()
                if delay > 0:
                    time.sleep(min(delay, interval))
                    continue
                ok, frame = self.camera.read()
                if not ok or frame is None:
                    self._error = "The camera stopped returning frames."
                    break
                if discard:
                    discard -= 1
                    continue
                now = time.monotonic()
                deadline = now + interval
                frames += 1
                if now - window_start >= 1.0:
                    self._live_fps = frames / (now - window_start)
                    window_start, frames = now, 0
                self.camera.publish_latest_frame(frame)
                recorder = self._recorder
                if recorder is not None:
                    recorder.enqueue(frame, now)
                with self._frame_ready:
                    self._sequence += 1
                    self._frame_ready.notify_all()
        except Exception as exc:
            self._error = str(exc)
        if self._running:  # the loop ended on its own: release the device
            self._running = False
            recorder, self._recorder = self._recorder, None
            if recorder is not None:
                recorder.request_stop()
            self.camera.close()
            self.camera.clear_latest_frame()
            with self._frame_ready:
                self._frame_ready.notify_all()

    def wait_for_jpeg(self, after: int, timeout: float = 2.0) -> tuple[int, bytes | None]:
        """Block until a frame newer than `after` exists. Returns (sequence, jpeg or None)."""
        with self._frame_ready:
            self._frame_ready.wait_for(lambda: self._sequence > after or not self._running, timeout)
            sequence = self._sequence
        frame = self.camera.latest_frame()
        if frame is None or sequence <= after:
            return after, None
        ok, encoded = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 80])
        return sequence, encoded.tobytes() if ok else None

    # -- captures ------------------------------------------------------------

    def _current_frame(self):
        frame = self.camera.latest_frame()
        if not self._running or frame is None:
            raise RuntimeError("Start the camera first.")
        return frame

    def capture_photo(self) -> Path:
        frame = self._current_frame()
        self.captures_dir.mkdir(parents=True, exist_ok=True)
        path = self.captures_dir / f"camera_{datetime.now():%Y%m%d_%H%M%S}.png"
        if not cv2.imwrite(str(path), frame.copy()):
            raise RuntimeError("The photo could not be written.")
        self.last_capture = path.name
        return path

    def start_recording(self) -> Path:
        with self._lock:
            if self._recorder is not None:
                raise RuntimeError("Recording is already running.")
            frame = self._current_frame()
            height, width = frame.shape[:2]
            with self._pending_lock:
                if self._pending_mode is not None:
                    raise RuntimeError("The video mode is still changing.")
            self.captures_dir.mkdir(parents=True, exist_ok=True)
            path = self.captures_dir / f"recording_{datetime.now():%Y%m%d_%H%M%S}.mp4"
            recorder = Recorder(path, float(self.settings["fps"]), (width, height))
            recorder.start()
            self._recorder = recorder
            return path

    def stop_recording(self) -> None:
        with self._lock:
            recorder, self._recorder = self._recorder, None
        if recorder is None:
            return
        recorder.request_stop()
        recorder.join(timeout=10.0)
        if recorder.error:
            self._error = f"Recording error: {recorder.error}"
        elif recorder.path.exists():
            self.last_capture = recorder.path.name

    # -- state ---------------------------------------------------------------

    def snapshot(self) -> dict:
        capabilities = self.camera.capabilities if self._running else None
        recorder = self._recorder
        return {
            "running": self._running,
            "device": self._device_index,
            "devices": self.device_list(),
            "settings": self.settings,
            "liveFps": round(self._live_fps, 1),
            "ledSupported": bool(capabilities and capabilities.led_supported),
            "recording": None if recorder is None else recorder.path.name,
            "lastCapture": self.last_capture,
            "error": self._error,
            "controlError": self._control_error,
        }
