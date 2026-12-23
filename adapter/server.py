"""Local HTTP adapter between the React/Tauri UI and the Python hardware services.

The adapter binds to loopback only. It is the only route from the WebView to hardware.

Because any web page in a browser can send requests to 127.0.0.1, three rules apply:
- the Host header must name this loopback server (blocks DNS rebinding);
- every POST needs an allowed Origin and a JSON body (blocks cross-site form posts);
- camera and video images, which <img> loads without an Origin, need the per-process token.
"""

from __future__ import annotations

import json
import os
import secrets
import signal
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Callable, Iterable
from urllib.parse import parse_qs, urlsplit

from .service import Service

ADAPTER_VERSION = "0.2.0"
HOST = "127.0.0.1"
DEFAULT_PORT = 8765
MAX_BODY_BYTES = 1_000_000

# Origins the WebView may call from: Tauri production and the Vite dev server.
ALLOWED_ORIGINS = frozenset({"tauri://localhost", "http://tauri.localhost", "http://localhost:1420"})


def list_serial_ports() -> list[dict[str, str]]:
    """Return serial ports as {device, description}. Imported lazily so tests need no hardware."""
    from serial.tools import list_ports

    return [
        {"device": info.device, "description": info.description or ""}
        for info in sorted(list_ports.comports(), key=lambda p: p.device)
    ]


def _refuse(error: str) -> None:
    if error:
        raise RuntimeError(error)


def _pump(service: Service, body: dict) -> None:
    session = service.board(body.get("port"))
    channel = int(body["channel"])
    result = session.start_manual(channel) if body["on"] else session.stop_manual(channel)
    _refuse("" if result.success else result.message)


def _wave_start(service: Service, body: dict) -> None:
    from .service import definition_from_json

    service.board(body.get("port")).start_wave(
        definition_from_json(body["definition"]), int(body["channel"])
    )


def _camera(method: str):
    def run(service: Service, body: dict):
        path = getattr(service.camera, method)()
        return None if path is None else {"path": str(path)}

    return run


# Every state-changing action. Each returns None or a JSON object to merge into the reply.
POST_ROUTES: dict[str, Callable[[Service, dict], dict | None]] = {
    "/api/board/connect": lambda s, b: s.connect(str(b["port"])),
    "/api/board/disconnect": lambda s, b: s.disconnect(str(b["port"])),
    "/api/board/select": lambda s, b: s.select(str(b["port"])),
    "/api/board/rename": lambda s, b: s.rename(str(b["port"]), str(b["name"])),
    "/api/stop-all": lambda s, b: _refuse(s.stop_all()),
    "/api/release": lambda s, b: _refuse(s.shutdown()),
    "/api/pump": _pump,
    "/api/pump/amplitude": lambda s, b: _refuse(
        s.board(b.get("port")).set_amplitude(int(b["channel"]), int(b["value"]))),
    "/api/driver/frequency": lambda s, b: _refuse(
        s.board(b.get("port")).set_frequency(int(b["driver"]), int(b["value"]))),
    "/api/driver/waveform": lambda s, b: _refuse(
        s.board(b.get("port")).set_waveform(int(b["driver"]), str(b["waveform"]))),
    "/api/wave/start": _wave_start,
    "/api/wave/stop": lambda s, b: s.board(b.get("port")).stop_wave(int(b["channel"])),
    "/api/waveforms/save": lambda s, b: {"waveform": s.waveform_save(b["definition"])},
    "/api/waveforms/delete": lambda s, b: s.waveform_delete(str(b["id"])),
    "/api/sensors/logging/start": lambda s, b: {
        "path": str(s.sensors.start_logging(str(b["path"]), float(b["interval"])))},
    "/api/sensors/logging/stop": lambda s, b: s.sensors.stop_logging(),
    "/api/session/save": lambda s, b: {"name": s.session_save(str(b["name"]), dict(b.get("uiState") or {}))},
    "/api/session/load": lambda s, b: s.session_load(str(b["name"])),
    "/api/folder": lambda s, b: {"path": s.open_folder(str(b["which"]))},
    "/api/camera/refresh": lambda s, b: {"devices": s.camera.refresh_devices()},
    "/api/camera/start": lambda s, b: s.camera.start(int(b["index"])),
    "/api/camera/stop": _camera("stop"),
    "/api/camera/settings": lambda s, b: s.camera.update_settings(b),
    "/api/camera/photo": _camera("capture_photo"),
    "/api/camera/record/start": _camera("start_recording"),
    "/api/camera/record/stop": _camera("stop_recording"),
    "/api/analytics/load": lambda s, b: s.analytics.load(str(b["path"])),
    "/api/analytics/config": lambda s, b: s.analytics.update_config(b),
    "/api/analytics/start": lambda s, b: s.analytics.start(),
    "/api/analytics/stop": lambda s, b: s.analytics.stop(),
    "/api/analytics/export": lambda s, b: {"path": str(s.analytics.export_csv())},
}


class AdapterHandler(BaseHTTPRequestHandler):
    # Set by make_server().
    ports_provider: Callable[[], Iterable[dict[str, str]]] = staticmethod(list_serial_ports)
    service: Service
    token: str

    server_version = f"FluidicStudioAdapter/{ADAPTER_VERSION}"

    def log_message(self, format: str, *args) -> None:  # keep stdout quiet for the desktop host
        return

    def _cors_headers(self) -> None:
        origin = self.headers.get("Origin")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Accept, Content-Type")

    def _send(self, status: int, body: bytes, content_type: str) -> None:
        self.send_response(status)
        self._cors_headers()
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _send_json(self, status: int, payload: dict) -> None:
        self._send(status, json.dumps(payload).encode("utf-8"), "application/json; charset=utf-8")

    def _host_is_local(self) -> bool:
        port = self.server.server_address[1]
        return self.headers.get("Host") in {f"{HOST}:{port}", f"localhost:{port}"}

    def do_OPTIONS(self) -> None:  # noqa: N802 - http.server naming
        self.send_response(204)
        self._cors_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_POST(self) -> None:  # noqa: N802 - http.server naming
        if not self._host_is_local() or self.headers.get("Origin") not in ALLOWED_ORIGINS:
            self._send_json(403, {"error": "request origin not allowed"})
            return
        if self.headers.get("Content-Type", "").split(";")[0].strip() != "application/json":
            self._send_json(415, {"error": "send application/json"})
            return
        action = POST_ROUTES.get(urlsplit(self.path).path)
        if action is None:
            self._send_json(404, {"error": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", 0))
            if not 0 <= length <= MAX_BODY_BYTES:
                raise ValueError("request body too large")
            body = json.loads(self.rfile.read(length) or b"{}")
            if not isinstance(body, dict):
                raise ValueError("send a JSON object")
        except ValueError as exc:
            self._send_json(400, {"error": str(exc)})
            return
        try:
            extra = action(self.service, body)
        except KeyError as exc:
            self._send_json(400, {"error": f"missing field {exc}"})
        except Exception as exc:  # report to the UI; the adapter keeps running
            self._send_json(409, {"error": str(exc) or exc.__class__.__name__})
        else:
            self._send_json(200, {"ok": True, **(extra or {})})

    def do_GET(self) -> None:  # noqa: N802 - http.server naming
        if not self._host_is_local():
            self._send_json(403, {"error": "request host not allowed"})
            return
        parts = urlsplit(self.path)
        path = parts.path
        query = {key: values[0] for key, values in parse_qs(parts.query).items()}
        try:
            if path == "/api/health":
                self._send_json(200, {"ok": True, "version": ADAPTER_VERSION})
            elif path == "/api/ports":
                try:
                    ports = list(self.ports_provider())
                except Exception as exc:
                    self._send_json(500, {"error": f"port scan failed: {exc}"})
                    return
                self._send_json(200, {"ports": ports})
            elif path == "/api/token":
                # Readable only by allowed origins: others get no CORS header.
                self._send_json(200, {"token": self.token})
            elif path == "/api/state":
                self._send_json(200, self.service.state())
            elif path == "/api/sensors/history":
                points = self.service.sensors.history(
                    query["port"], query["sensor"], float(query.get("since", 0)))
                self._send_json(200, {"points": points})
            elif path == "/api/waveforms":
                self._send_json(200, {"waveforms": self.service.waveform_list()})
            elif path == "/api/camera":
                self._send_json(200, self.service.camera.snapshot())
            elif path == "/api/analytics":
                self._send_json(200, self.service.analytics.snapshot())
            elif path == "/api/analytics/results":
                self._send_json(200, self.service.analytics.results())
            elif path == "/api/analytics/videos":
                self._send_json(200, {"videos": self.service.analytics.videos()})
            elif path in {"/api/camera/stream", "/api/analytics/frame"}:
                if not secrets.compare_digest(query.get("t", ""), self.token):
                    self._send_json(403, {"error": "missing token"})
                elif path == "/api/camera/stream":
                    self._stream_camera()
                else:
                    self._send(200, self.service.analytics.frame_jpeg(int(query.get("index", 0))),
                               "image/jpeg")
            else:
                self._send_json(404, {"error": "not found"})
        except (BrokenPipeError, ConnectionError):
            return
        except KeyError as exc:
            self._send_json(400, {"error": f"missing field {exc}"})
        except Exception as exc:
            self._send_json(409, {"error": str(exc) or exc.__class__.__name__})

    def _stream_camera(self) -> None:
        """MJPEG preview: an <img> pointed here shows the live picture."""
        camera = self.service.camera
        self.send_response(200)
        self._cors_headers()
        self.send_header("Content-Type", "multipart/x-mixed-replace; boundary=frame")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        sequence = 0
        try:
            while camera.is_running:
                sequence, jpeg = camera.wait_for_jpeg(sequence)
                if jpeg is None:
                    continue
                self.wfile.write(
                    b"--frame\r\nContent-Type: image/jpeg\r\nContent-Length: "
                    + str(len(jpeg)).encode() + b"\r\n\r\n" + jpeg + b"\r\n"
                )
        except OSError:
            return  # the page was closed


class AdapterServer(ThreadingHTTPServer):
    # On Windows, address reuse would let a second adapter share the port and split the requests.
    allow_reuse_address = os.name != "nt"


def make_server(port: int = DEFAULT_PORT, ports_provider=None, service: Service | None = None) -> AdapterServer:
    """Create the adapter server. Pass ports_provider and service in tests."""
    service = service or Service()
    handler = type(
        "BoundAdapterHandler",
        (AdapterHandler,),
        {
            "ports_provider": staticmethod(ports_provider or list_serial_ports),
            "service": service,
            "token": secrets.token_urlsafe(24),
        },
    )
    server = AdapterServer((HOST, port), handler)
    server.service = service
    return server


def _interrupt(*_args) -> None:
    raise KeyboardInterrupt


def main() -> None:
    from backend.application_paths import ensure_runtime_directories

    ensure_runtime_directories()  # as app.py did at startup
    server = make_server()
    for name in ("SIGTERM", "SIGBREAK"):
        if hasattr(signal, name):
            signal.signal(getattr(signal, name), _interrupt)
    print(f"FluidicStudio adapter {ADAPTER_VERSION} listening on http://{HOST}:{server.server_port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.service.shutdown()  # never leave pumps running behind a stopped adapter
        server.server_close()


if __name__ == "__main__":
    main()
