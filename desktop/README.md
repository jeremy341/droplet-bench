# Droplet Bench desktop (React + Tauri)

The desktop front end. The look follows the Orchard manner (flat tinted blocks, docs-style sidebar, concentric
radii, Allo) with one muted slate accent; red is only for stop and danger. Orchard is AGPL and none of its code
is used. Charts are Bklit UI (MIT).

The window talks to the Python adapter (`adapter/server.py`) on `127.0.0.1:8765`. The adapter is the only route
from the window to hardware, and it calls the functions in `backend/`.

## Run in development

Terminal 1, from the repository root (Python 3.11+):

```powershell
python -m adapter.server
```

Terminal 2:

```powershell
cd desktop
npm install
npm run tauri dev
```

The app does not start the adapter itself, and there is no installer that bundles Python yet. Closing the window
asks the adapter to stop all outputs. If a board does not confirm, the window stays open once and shows
why; closing again closes it.

## Checks

```powershell
npx tsc --noEmit
npm run build
cd src-tauri; cargo check
cd ../..; python -m pytest -q
```

`tests/test_adapter_byte_parity.py` compares the serial bytes the adapter writes with a recording of the removed
PyQt app doing the same actions (`tests/golden/legacy_scenario.json`), against a fake serial port.

## Layout of `src`

- `app/` shell: sidebar, instrument bar, hash routing (`#pumps`), adapter API, shared instrument state.
- `ui/` component kit. Pages import from `../ui` only.
- `components/charts/` Bklit UI line chart and y axis (installed with `npx shadcn add @bklit/line-chart`, see
  `components.json`). Local changes are marked `Droplet Bench`. Pages use the wrapper in `ui/chart.tsx`.
- `pages/` one file or folder per route.

## Status

Home, Pumps, Wave, Sensors, Camera, Analytics and Workspace are wired to the adapter. Valves is a placeholder.
Theme: light only.

Not verified yet: a real Multiboard, a real camera, and a packaged build.
