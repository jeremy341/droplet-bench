# Droplet Bench

A Windows desktop app for running a microfluidics bench. It drives the pumps on a Bartels mp-Multiboard2, plots and logs sensor readings, records from a Dino-Lite microscope camera, and measures droplets in the videos you record. You do all of that in one window instead of juggling several tools. It is an independent project, not made or endorsed by Bartels Mikrotechnik or Dino-Lite.

> [!IMPORTANT]
> The React + Tauri version has only been tested against a simulated board. It hasn't run on a real Multiboard or camera yet, so check every output on the bench before you rely on it.

![Pumps page with six channels, CH1 switched on](docs/images/pumps.png)

*Pumps. Screenshots were taken with a simulated board.*

## What you can do with it

- **Run pumps by hand.** Set frequency and amplitude, and switch each of the six channels on or off. **Stop all** is always in the top bar.
- **Run waveforms.** Build a triangle, sine, sawtooth or square amplitude pattern, preview the steps, and save it to reuse.
- **Watch and log sensors.** Live plots, with CSV logging.
- **Use the microscope.** Preview, take photos, record video, and adjust exposure, brightness and the LED.
- **Analyze droplets.** Open a recording to get droplet count, length, velocity, spacing and generation rate, then export them as CSV.
- **Put two tools side by side** in the Workspace, and save your setup as a session.

![Wave page showing a triangle waveform preview](docs/images/wave.png)

![Workspace with pump control beside live sensor data](docs/images/workspace.png)

Valves aren't supported yet. That page is a placeholder.

## Get it running

There's no installer yet. You'll need Windows 10 or 11 and Python 3.11 or newer.

The app has two parts: a small Python service that talks to the hardware, and the window you click around in.

**Quickest way:** download `droplet-bench.exe` and the source zip from the same [release](https://github.com/jeremy341/droplet-bench/releases). Unzip the source, start the service from it as in terminal 1 below, then open the `.exe`.

**From source:** you'll also need Node.js and Rust, and you run one terminal for each part.

**Terminal 1**, from the project folder:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m adapter.server
```

**Terminal 2**, also from the project folder:

```powershell
cd desktop
npm install
npm run tauri dev
```

Start terminal 1 first, because the window doesn't start the Python service for you.

### Getting DNX64 for the microscope (optional)

Basic camera preview works without it. Some microscope controls need DNX64, Dino-Lite's software development kit (SDK). It's proprietary, so it isn't included here and you have to request your own copy. Dino-Lite says it's free, but you sign a license agreement first.

1. **Request it.**
   - In North or South America, use the form on [Dino-Lite US's SDK page](https://www.dinolite.us/support/about-the-dino-lite-sdk/). They say a download link arrives within 1 to 2 business days.
   - Anywhere else, ask your [local Dino-Lite distributor](https://www.dino-lite.com/contact01.php).
2. **Install it.** You need `DNX64.dll`, `DNX32.dll` and `libusbK.dll`, all three in the same folder. With the usual 64-bit Python, `DNX64.dll` must be the 64-bit one.
3. **Tell the app where it is.** Any one of these works:
   - Put the three files in `C:\Program Files\DNX64\`.
   - Or put them in `vendor\dnx64\` inside the project folder. Git ignores that folder.
   - Or keep them elsewhere and point to the DLL before starting the Python service: `$env:DNX64_DLL = "D:\path\to\DNX64.dll"`
4. **Restart the Python service** and reconnect the camera.

The app looks for `DNX64_DLL` first, then `vendor\dnx64\`, then `Program Files`. For more, see the [DNX64 reference](docs/DNX64_REFERENCE.md) and Dino-Lite's [Python examples](https://github.com/dino-lite/DNX64-Python-API).

## Before you switch anything on

Read the [User Guide](docs/USER_GUIDE.md) and check that your board matches the app's assumptions:

| Channels | Driver | Shared frequency |
|---|---|---|
| CH1 to CH4 | mp-Highdriver4 | F0 |
| CH5 | mp-Lowdriver | F1 |
| CH6 | mp-Driver | F2 |

The app doesn't detect drivers. It reads them from [`data/driver_config.json`](data/driver_config.json), so edit that file if your hardware differs.

Also worth knowing:

- CH1 to CH4 have their own amplitude and on/off switch, but share one frequency and wave shape.
- A channel can be run by hand or by a waveform, not both at once.
- If the board stops answering or the cable drops, **don't assume the pumps are off**. Look at the bench.
- Loading a session restores settings. It never switches an output back on.

## Working on the code

```powershell
python -m pip install -r requirements-dev.txt
pytest -q
```

Tests run without hardware, so passing tests don't prove anything about physical behaviour. Some also depend on vendor files that aren't in the repository.

| Folder | What's in it |
|---|---|
| [`desktop/`](desktop/README.md) | The React + Tauri window |
| [`adapter/`](adapter/) | The local service between the window and the hardware code |
| [`backend/`](backend/) | Serial protocol, waveforms, camera, logging and analytics |
| `user_data/` | Your logs, captures and sessions. Keep real experiment data out of Git. |

More detail: [architecture](docs/SOFTWARE_ARCHITECTURE.md), [board protocol](docs/BOARD_COMMUNICATION.md), [hardware limits](docs/HARDWARE_LIMITATIONS.md), [troubleshooting](docs/TESTING_DIAGNOSTICS.md) and the [full index](docs/INDEX.md). Some of these guides still describe the old PyQt window. Their hardware and safety rules still apply.
