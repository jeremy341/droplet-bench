"""Offline droplet analysis of a recording, without Qt.

Follows ui/pages/Analytics.py of the legacy app. All image processing stays in backend.analytics.
"""

from __future__ import annotations

import threading
from dataclasses import asdict
from pathlib import Path

from backend.application_paths import (
    ANALYTICS_DIR,
    ANALYTICS_EXPORT_DIR,
    ANALYTICS_SETTINGS_PATH,
    CAPTURES_DIR,
)

try:
    import cv2
    from backend.analytics.analyzer import DropletAnalyzer, compute_cache_key
    from backend.analytics.calibration import manual_scale, scale_from_reference
    from backend.analytics.csv_export import export_result_csv, unique_path
    from backend.analytics.models import AnalysisConfig, Calibration
    from backend.analytics.render import render_analysis_frame
    from backend.analytics.result_store import ResultStore
    from backend.analytics.video_source import SUPPORTED_EXTENSIONS, VideoSource, discover_videos
except ImportError:  # OpenCV is optional; every endpoint then reports it
    cv2 = None


class AnalyticsController:
    def __init__(self, analytics_dir: Path = ANALYTICS_DIR, settings_path: Path = ANALYTICS_SETTINGS_PATH,
                 export_dir: Path = ANALYTICS_EXPORT_DIR, captures_dir: Path = CAPTURES_DIR) -> None:
        self.export_dir = Path(export_dir)
        self.captures_dir = Path(captures_dir)
        self._analytics_dir = Path(analytics_dir)
        self._settings_path = Path(settings_path)
        self._store = None
        self._config = None
        self._source = None
        self._result = None
        self._lock = threading.RLock()  # also serialises access to the shared VideoCapture
        self._thread: threading.Thread | None = None
        self._cancel = threading.Event()
        self._progress = (0, 0)
        self._error = ""
        self._last_export = ""

    def _ready(self) -> None:
        if cv2 is None:
            raise RuntimeError("OpenCV is not installed.")
        if self._store is None:
            self._store = ResultStore(self._analytics_dir, self._settings_path)
            self._config = self._store.load_settings()

    @property
    def is_running(self) -> bool:
        return self._thread is not None and self._thread.is_alive()

    def _require_idle(self) -> None:
        if self.is_running:
            raise RuntimeError("Stop the running analysis first.")

    def videos(self) -> list[dict]:
        self._ready()
        return [{"path": str(p), "name": p.name} for p in discover_videos(self.captures_dir)]

    def load(self, path_text: str) -> None:
        self._ready()
        self._require_idle()
        path = Path(path_text.strip().strip('"')).expanduser()
        if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
            raise ValueError("Choose a video file (" + ", ".join(sorted(SUPPORTED_EXTENSIONS)) + ").")
        with self._lock:
            source = VideoSource(path)
            source.open()  # a file that fails to open leaves the loaded one usable
            if self._source is not None:
                self._source.release()
            self._source = source
            self._result = None
            self._error = ""
            self._last_export = ""
            meta = source.metadata
            calibration = self._config.calibration
            if calibration.calibrated and not calibration.compatible_with(meta.width, meta.height):
                self._config.calibration = Calibration(None, (meta.width, meta.height), "pixels")
                self._store.save_settings(self._config)
            # Restore a matching cached result when possible.
            cached = self._store.load_cached(meta.path, compute_cache_key(meta.path, self._config))
            if cached is not None:
                self._apply(cached)

    def _apply(self, result) -> None:
        self._result = result
        self._config = AnalysisConfig.from_dict(result.config.to_dict())
        self._store.save_settings(self._config)

    def update_config(self, changes: dict) -> None:
        """Calibration, region, flow direction and detection limits. Clears the current result."""
        self._ready()
        self._require_idle()
        with self._lock:
            config = AnalysisConfig.from_dict(self._config.to_dict())
            if "calibration" in changes:
                if self._source is None:
                    raise ValueError("Load a video first.")
                resolution = (self._source.metadata.width, self._source.metadata.height)
                spec = changes["calibration"]
                if spec["mode"] == "pixels":
                    config.calibration = Calibration(None, resolution, "pixels")
                elif spec["mode"] == "manual":
                    config.calibration = manual_scale(float(spec["umPerPx"]), resolution)
                else:
                    (x0, y0), (x1, y1) = spec["line"]
                    length_px = (((x1 - x0) * resolution[0]) ** 2 + ((y1 - y0) * resolution[1]) ** 2) ** 0.5
                    config.calibration = scale_from_reference(length_px, float(spec["knownLengthUm"]), resolution)
            if "roi" in changes:
                config.roi = tuple(float(v) for v in changes["roi"])
                config.roi = config.normalized_roi()
            if "flow" in changes:
                flow = changes["flow"]
                if flow is None:
                    config.flow_direction = None
                else:
                    (x0, y0), (x1, y1) = flow
                    meta = self._source.metadata if self._source else None
                    if meta is None:
                        raise ValueError("Load a video first.")
                    dx, dy = (x1 - x0) * meta.width, (y1 - y0) * meta.height
                    norm = (dx * dx + dy * dy) ** 0.5
                    if norm <= 0:
                        raise ValueError("Drag from upstream to downstream.")
                    config.flow_direction = (dx / norm, dy / norm)
            if "minAreaPx" in changes:
                config.min_area_px = None if changes["minAreaPx"] is None else float(changes["minAreaPx"])
            if "maxAreaPx" in changes:
                config.max_area_px = None if changes["maxAreaPx"] is None else float(changes["maxAreaPx"])
            if "backgroundSamples" in changes:
                config.background_samples = max(1, int(changes["backgroundSamples"]))
            if config.to_dict() == self._config.to_dict():
                return
            self._config = config
            self._store.save_settings(config)
            self._result = None

    def start(self) -> None:
        self._ready()
        with self._lock:
            self._require_idle()
            if self._source is None:
                raise ValueError("Load a video first.")
            path = self._source.metadata.path
            config = AnalysisConfig.from_dict(self._config.to_dict())
            self._cancel.clear()
            self._error = ""
            self._result = None
            self._progress = (0, self._source.metadata.frame_count)
            self._thread = threading.Thread(
                target=self._run, args=(path, config), name="analytics", daemon=True
            )
            self._thread.start()

    def _run(self, path: Path, config) -> None:
        try:
            result = DropletAnalyzer(config).analyze(
                path,
                progress_callback=lambda done, total: setattr(self, "_progress", (done, total)),
                cancel_check=self._cancel.is_set,
            )
            with self._lock:
                self._store.save_result(result)  # incomplete runs are never cached
                self._apply(result)
        except Exception as exc:  # report to the UI instead of losing the thread
            self._error = str(exc)

    def stop(self) -> None:
        self._cancel.set()

    def join(self, timeout: float | None = None) -> None:
        if self._thread is not None:
            self._thread.join(timeout)

    def shutdown(self) -> None:
        self._cancel.set()
        self.join(3.0)
        with self._lock:
            if self._source is not None:
                self._source.release()

    def frame_jpeg(self, index: int) -> bytes:
        self._ready()
        with self._lock:
            if self._source is None:
                raise ValueError("Load a video first.")
            meta = self._source.metadata
            index = max(0, min(meta.frame_count - 1, int(index)))
            raw = self._source.read_frame(index)
            result = self._result
            config = self._config
            if result is not None:
                image = render_analysis_frame(
                    raw, roi_px=result.roi_px, flow_direction=result.flow_direction,
                    line_a_s=result.line_a_s, line_b_s=result.line_b_s,
                    overlays=result.overlays.get(index, []),
                    calibration_um_per_px=result.config.calibration.um_per_px,
                )
            else:
                x, y, w, h = config.normalized_roi()
                roi = (int(round(x * meta.width)), int(round(y * meta.height)),
                       max(1, int(round(w * meta.width))), max(1, int(round(h * meta.height))))
                image = render_analysis_frame(
                    raw, roi_px=roi, flow_direction=config.flow_direction,
                    calibration_um_per_px=config.calibration.um_per_px,
                )
        ok, encoded = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, 85])
        if not ok:
            raise RuntimeError("The frame could not be encoded.")
        return encoded.tobytes()

    def export_csv(self) -> Path:
        self._ready()
        with self._lock:
            if self._result is None or not self._result.measurements:
                raise ValueError("There are no results to export.")
            stem = f"{self._result.metadata.path.stem}_analytics"
            target = export_result_csv(self._result, unique_path(self.export_dir, stem))
            self._last_export = str(target)
            return target

    def snapshot(self) -> dict:
        video = None
        config = None
        if self._config is not None:
            calibration = self._config.calibration
            config = {
                "umPerPx": calibration.um_per_px,
                "scaleSource": calibration.source,
                "roi": list(self._config.normalized_roi()),
                "flow": list(self._config.flow_direction) if self._config.flow_direction else None,
                "minAreaPx": self._config.min_area_px,
                "maxAreaPx": self._config.max_area_px,
                "backgroundSamples": self._config.background_samples,
            }
        if self._source is not None:
            meta = self._source.metadata
            video = {"path": str(meta.path), "name": meta.path.name, "width": meta.width,
                     "height": meta.height, "fps": meta.fps, "frames": meta.frame_count}
        result = self._result
        return {
            "video": video,
            "config": config,
            "running": self.is_running,
            "progress": {"done": self._progress[0], "total": self._progress[1]},
            "error": self._error,
            "lastExport": self._last_export,
            "resultId": None if result is None else f"{result.cache_key}:{id(result)}",
            "complete": None if result is None else result.complete,
        }

    def results(self) -> dict:
        with self._lock:
            if self._result is None:
                return {"summary": None, "measurements": []}
            return {
                "summary": asdict(self._result.summary),
                "measurements": [asdict(m) for m in self._result.measurements],
            }
