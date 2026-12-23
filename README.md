# FluidicStudio

FluidicStudio puts pump control, sensor traces and microscope video in one Windows desktop app for a microfluidics bench. You can drive a Bartels mp-Multiboard2 manually or from a generated waveform, log sensor readings to CSV, record from a Dino-Lite camera, and analyze droplets in saved video afterward.

## Run from source

Use Windows 10 or 11, Python 3.11 or newer, Node.js, and Rust (for Tauri). From the repository root:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m adapter.server        # terminal 1: local adapter on 127.0.0.1:8765
cd desktop
npm install
npm run tauri dev               # terminal 2 (from desktop/): the app window
```

The app is a React + Tauri window that talks to the Python backend through the local adapter in [`adapter/`](adapter/). Start the adapter first: the window does not start it. See [desktop/README.md](desktop/README.md).

The older guides under `docs/` still describe the removed PyQt window. Hardware, protocol and safety rules in them still apply.

Read the [User Guide](docs/USER_GUIDE.md) before enabling an output. There is no public installer in this repository. Basic camera preview uses OpenCV/DirectShow. The optional, proprietary Dino-Lite DNX64 runtime is supplied separately and is not bundled. The app exposes supported exposure, brightness and LED on/off controls; LED intensity is not exposed on the current setup.

## How the bench is connected

```text
Windows PC
├─ USB serial → Bartels mp-Multiboard2
│  ├─ Driver 0 / F0 → CH1–CH4 (mp-Highdriver4)
│  ├─ Driver 1 / F1 → CH5 (mp-Lowdriver)
│  ├─ Driver 2 / F2 → CH6 (mp-Driver)
│  └─ sensor measurements → live history and CSV
└─ USB video → Dino-Lite → previews / captures → offline video Analytics
```

That is the shipped [driver configuration](data/driver_config.json), not an automatic hardware scan. Verify it against the physical board. CH1–CH4 have independent amplitude and on/off controls but share driver-level frequency and carrier settings. Manual Pumps and Wave can use different channels simultaneously; they cannot both own the same channel.

The two-panel Workspace uses the same pump, sensor, wave and camera state as the full pages, including one shared camera runtime. Session restore brings back setup and saved data; it does not automatically start previous outputs. A missing acknowledgement or dropped serial connection leaves the physical pump state **unknown**. Verify the state on the bench rather than assuming a disconnect turned the pumps off.

## What is still open

- Driver fingerprint tools are for research. Production driver selection still comes from configuration.
- Valves are a placeholder, and Analytics processes recorded video rather than individual photos.
- A software code path is not a bench validation for every board, driver or sensor. The historical droplet videos and result manifests are not tracked, so the old benchmark cannot be reproduced from a clean clone.

Generated logs, captures, sessions and exports go in [`user_data/`](user_data/). Keep real experiment data out of Git.

## Develop and troubleshoot

```powershell
python -m pip install -r requirements-dev.txt
pytest -q
```

The local suite includes software tests and environment-dependent checks. A run without hardware or vendor dependencies does not establish physical behavior.

- [User docs](docs/user/INDEX.md) and [page guides](docs/INDEX.md)
- [Developer docs](docs/developer/INDEX.md), [app architecture](docs/SOFTWARE_ARCHITECTURE.md), and [board protocol](docs/BOARD_COMMUNICATION.md)
- [Hardware limits](docs/HARDWARE_LIMITATIONS.md) and [testing and diagnostics](docs/TESTING_DIAGNOSTICS.md)
- [Camera engine](docs/CAMERA_ENGINE.md), [Analytics engine](docs/ANALYTICS_ENGINE.md), and [roadmap](docs/FUTURE_ROADMAP.md)
