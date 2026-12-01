"""Tests for the local adapter HTTP API. They never touch serial hardware."""

import json
import threading
import urllib.request

import pytest

from adapter.server import ADAPTER_VERSION, make_server


@pytest.fixture
def adapter():
    ports = [{"device": "COM4", "description": "mp-Multiboard2"}]
    server = make_server(port=0, ports_provider=lambda: ports)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_port}"
    finally:
        server.shutdown()
        server.server_close()


def _get(url, origin=None):
    request = urllib.request.Request(url)
    if origin:
        request.add_header("Origin", origin)
    with urllib.request.urlopen(request, timeout=5) as response:
        return response.status, dict(response.headers), json.loads(response.read())


def test_health_reports_version(adapter):
    status, _, body = _get(f"{adapter}/api/health")
    assert status == 200
    assert body == {"ok": True, "version": ADAPTER_VERSION}


def test_ports_returns_provider_list(adapter):
    status, _, body = _get(f"{adapter}/api/ports")
    assert status == 200
    assert body["ports"] == [{"device": "COM4", "description": "mp-Multiboard2"}]


def test_allowed_origin_is_echoed_for_dev_server(adapter):
    _, headers, _ = _get(f"{adapter}/api/health", origin="http://localhost:1420")
    assert headers["Access-Control-Allow-Origin"] == "http://localhost:1420"


def test_unknown_origin_gets_no_cors_header(adapter):
    _, headers, _ = _get(f"{adapter}/api/health", origin="https://example.com")
    assert "Access-Control-Allow-Origin" not in headers


def test_unknown_path_returns_404(adapter):
    with pytest.raises(urllib.error.HTTPError) as info:
        _get(f"{adapter}/api/nope")
    assert info.value.code == 404


def test_port_scan_failure_is_reported_not_raised():
    def broken():
        raise OSError("driver gone")

    server = make_server(port=0, ports_provider=broken)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        with pytest.raises(urllib.error.HTTPError) as info:
            _get(f"http://127.0.0.1:{server.server_port}/api/ports")
        assert info.value.code == 500
    finally:
        server.shutdown()
        server.server_close()


def test_server_binds_loopback_only():
    server = make_server(port=0, ports_provider=lambda: [])
    try:
        assert server.server_address[0] == "127.0.0.1"
    finally:
        server.server_close()
