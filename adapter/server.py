"""Local HTTP adapter between the React/Tauri UI and the Python hardware services.

The adapter binds to loopback only. It is the only route from the WebView to hardware, and
it owns no UI state. Endpoints are added as each React page is built.
"""

from __future__ import annotations

import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Callable, Iterable

ADAPTER_VERSION = "0.1.0"
HOST = "127.0.0.1"
DEFAULT_PORT = 8765

# Origins the WebView may call from: Tauri production and the Vite dev server.
ALLOWED_ORIGINS = frozenset({"tauri://localhost", "http://tauri.localhost", "http://localhost:1420"})


def list_serial_ports() -> list[dict[str, str]]:
    """Return serial ports as {device, description}. Imported lazily so tests need no hardware."""
    from serial.tools import list_ports

    return [
        {"device": info.device, "description": info.description or ""}
        for info in sorted(list_ports.comports(), key=lambda p: p.device)
    ]


class AdapterHandler(BaseHTTPRequestHandler):
    # Set by make_server().
    ports_provider: Callable[[], Iterable[dict[str, str]]] = staticmethod(list_serial_ports)

    server_version = f"FluidicStudioAdapter/{ADAPTER_VERSION}"

    def log_message(self, format: str, *args) -> None:  # keep stdout quiet for the desktop host
        return

    def _cors_headers(self) -> None:
        origin = self.headers.get("Origin")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Accept")

    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self._cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:  # noqa: N802 - http.server naming
        self.send_response(204)
        self._cors_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802 - http.server naming
        path = self.path.split("?", 1)[0]
        if path == "/api/health":
            self._send_json(200, {"ok": True, "version": ADAPTER_VERSION})
        elif path == "/api/ports":
            try:
                ports = list(self.ports_provider())
            except Exception as exc:  # report, do not crash the adapter
                self._send_json(500, {"error": f"port scan failed: {exc}"})
                return
            self._send_json(200, {"ports": ports})
        else:
            self._send_json(404, {"error": "not found"})


def make_server(port: int = DEFAULT_PORT, ports_provider=None) -> ThreadingHTTPServer:
    """Create the adapter server. Pass ports_provider in tests to avoid touching hardware."""
    handler = type(
        "BoundAdapterHandler",
        (AdapterHandler,),
        {"ports_provider": staticmethod(ports_provider or list_serial_ports)},
    )
    return ThreadingHTTPServer((HOST, port), handler)


def main() -> None:
    server = make_server()
    print(f"FluidicStudio adapter {ADAPTER_VERSION} listening on http://{HOST}:{server.server_port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
