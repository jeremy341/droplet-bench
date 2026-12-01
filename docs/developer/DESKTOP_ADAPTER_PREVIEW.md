# Desktop adapter preview

This is an isolated, read-only first step toward a new desktop shell. The existing Qt app remains the supported experiment application. This work does not replace the UI, modify the Python hardware backend, or add routes that open a board or control outputs.

The preview server binds only to IPv4 loopback and exposes health and serial-port metadata. Its HTTP test suite injects a fake port provider, uses an ephemeral loopback port, and requires no connected devices.

```powershell
python -m pytest -q tests/test_adapter_api.py
```

Before a new shell replaces the Qt app, reconcile the parallel ports and verify page, session, and shutdown parity. Physical and native packaging checks are separate from these HTTP tests.
