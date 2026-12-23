"""A recording stand-in for the Multiboard serial port, and the parity scenario.

The legacy golden file in tests/golden/ was recorded with this exact fake and this
exact list of actions, so the adapter replay in test_adapter_byte_parity.py can be
compared byte for byte. It answers like the protocol expects; it is not hardware.
"""

from __future__ import annotations

import queue
import threading
import time


class RecordingSerial:
    """Answers V, streams flow samples between DFON and DFOFF, and acknowledges the rest."""

    writes: list[str] = []
    lock = threading.Lock()

    def __init__(self, port=None, *args, **kwargs):
        self.port = port
        self.is_open = True
        self.reads: queue.Queue[bytes] = queue.Queue()
        self.streaming = False
        self.last_sample = 0.0

    def read(self, size: int = 1) -> bytes:
        try:
            return self.reads.get(timeout=0.01)
        except queue.Empty:
            # A silent stream makes the sensor watchdog restart it, which would add
            # DFOFF/DFON at a random point. Keep the samples coming instead.
            if self.streaming and time.monotonic() - self.last_sample > 0.2:
                self.last_sample = time.monotonic()
                return b"RSLF=0.00\r\n"
            return b""

    def write(self, payload: bytes) -> int:
        with RecordingSerial.lock:
            RecordingSerial.writes.append(payload.decode("latin-1"))
        if payload == b"V\r\n":
            self.reads.put(b"Multiboard Ready\r\n")
        elif payload == b"DFON\r\n":
            self.streaming = True
            self.reads.put(b"<< OK\r\nRSLF=0.00\r\nRSLF=0.00\r\n")
        else:
            if payload == b"DFOFF\r\n":
                self.streaming = False
            self.reads.put(b"<< OK\r\n")
        return len(payload)

    def flush(self) -> None:
        pass

    def reset_input_buffer(self) -> None:
        while not self.reads.empty():
            self.reads.get_nowait()

    def reset_output_buffer(self) -> None:
        pass

    def close(self) -> None:
        self.is_open = False


# [template, min, max, increment, step ms, cycle ms, cycles, driver Hz]
SHORT_SINE = ["Sine", 60, 140, 40, 100, 400, 1, 120]
LONG_RAMP = ["Sawtooth", 50, 150, 50, 5000, 15000, 1, 100]
SHORT_SQUARE = ["Square", 40, 200, 10, 100, 200, 2, 100]

# One run of everything the Pumps and Wave pages can send to the board.
SCENARIO = [
    ["start", 1],
    ["amplitude", 1, 150],
    ["amplitude", 2, 80],          # channel off: stored, nothing sent
    ["frequency", 0, 150],
    ["waveform", 0, "Rect."],      # refused while CH1 is on
    ["stop", 1],
    ["waveform", 0, "Rect."],
    ["start", 2],
    ["start", 5],
    ["amplitude", 5, 120],
    ["frequency", 1, 180],
    ["frequency", 2, 90],
    ["start", 6],
    ["stop_all"],
    ["wave_run", SHORT_SINE, 3],
    ["wave_run", SHORT_SQUARE, 4],
    ["wave_start", LONG_RAMP, 2],
    ["wave_stop", 2],
    ["start", 4],
    ["disconnect"],                # with CH4 still running
]


def definition_fields(values: list) -> dict:
    """The WaveformDefinition keyword arguments, as the legacy editor would hold them."""
    from backend.waveform_engine import timing_samples_per_cycle, WaveformDefinition

    template, low, high, increment, step_ms, cycle_ms, cycles, hertz = values
    fields = dict(name="Parity", template=template, min_vpp=low, max_vpp=high, increment_vpp=increment,
                  step_duration_ms=step_ms, cycle_duration_ms=cycle_ms, cycles=cycles,
                  driver_frequency_hz=hertz)
    fields["samples_per_cycle"] = max(1, timing_samples_per_cycle(WaveformDefinition(id="draft", **fields)))
    return fields
