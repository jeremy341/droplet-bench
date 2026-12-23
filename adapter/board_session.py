"""Headless board session: the connect, pump, wave and disconnect sequences from the legacy app.

Every backend call here mirrors the call the PyQt app made for the same user action. The order,
arguments and defaults are copied from the legacy code:

- open:          app.py connect_board()
- start / stop:  ui/pages/Pumps.py update_pump_enabled()
- amplitude:     ui/pages/Pumps.py update_amplitude()
- frequency:     ui/pages/Pumps.py update_frequency()
- wave shape:    ui/pages/Pumps.py update_waveform()
- stop all:      ui/pages/Pumps.py stop_all()
- wave test:     ui/pages/Waveform.py _on_test() / _on_stop()
- close:         app.py disconnect_board()

Nothing here builds serial bytes itself. The protocol stays in backend/. The tests in
tests/test_adapter_byte_parity.py check that the bytes written match the legacy app.
"""

from __future__ import annotations

import time
from threading import RLock, Thread

from backend.channel_ownership import ChannelOwnershipManager
from backend.driver_capabilities import capabilities_for_driver_index
from backend.driver_config import get_driver_config
from backend.pump_control import PumpControlService, PumpOperationResult
from backend.serial_manager import STREAMING, MultiboardConnection
from backend.wave_execution import WaveExecutionService
from backend.waveform_engine import WaveformDefinition, check_compatibility

# Defaults used by the legacy create_configured_drivers() and the pump page.
DEFAULT_FREQUENCY_HZ = 100
DEFAULT_WAVEFORM = "Sinus"
DEFAULT_AMPLITUDE_VPP = 100
# The legacy app's CH-to-driver layout (create_configured_drivers): CH1-4 -> 0, CH5 -> 1, CH6 -> 2.
DRIVER_CHANNELS = {0: (1, 2, 3, 4), 1: (5,), 2: (6,)}


class BoardSessionError(RuntimeError):
    """The board could not be opened or closed safely, or an action was refused."""


def driver_layout() -> list[dict]:
    """Configured driver types and limits. Used by the UI for slider ranges."""
    configuration = get_driver_config()
    layout = []
    for index, channels in DRIVER_CHANNELS.items():
        capability = capabilities_for_driver_index(index, configuration)
        layout.append({
            "index": index,
            "name": capability.display_name,
            "type": capability.driver_type,
            "channels": list(channels),
            "frequency": list(capability.frequency_limits),
            "amplitude": list(capability.amplitude_limits),
            "carrier": capability.supports_carrier_waveform,
            "quantization": capability.wave_quantization,
            "bits": capability.amplitude_control_bits,
        })
    return layout


def create_drivers() -> list[dict]:
    """The driver dictionaries of the legacy app, in the shape session_runtime expects."""
    return [
        {
            "driver_index": index,
            "frequency": DEFAULT_FREQUENCY_HZ,
            "waveform": DEFAULT_WAVEFORM,
            "channels": [
                {"channel": channel, "amplitude": DEFAULT_AMPLITUDE_VPP, "enabled": False,
                 "hardware_state": "unknown"}
                for channel in channels
            ],
        }
        for index, channels in DRIVER_CHANNELS.items()
    ]


class BoardSession:
    """One connected Multiboard, with the same backend objects the legacy app created for it."""

    def __init__(self, port: str, name: str = "MB1") -> None:
        self.port = port
        self.name = name
        self.connection: MultiboardConnection | None = None
        self.channel_ownership: ChannelOwnershipManager | None = None
        self.pump_control: PumpControlService | None = None
        self.wave_execution: WaveExecutionService | None = None
        self._firmware = "Detecting…"
        self.drivers = create_drivers()
        self._initializer: Thread | None = None
        # One pump transaction at a time, as the legacy page's "_operation_pending" guard did.
        # Stop all deliberately does not take this lock.
        self._lock = RLock()

    # -- connect -------------------------------------------------------------

    def open(self) -> None:
        """Mirror of app.py connect_board() without the Qt message boxes and activity log."""
        if self.connection is not None:
            return
        try:
            connection = MultiboardConnection(self.port)
            connection.open()
        except Exception as exc:
            raise BoardSessionError(f"Could not open {self.port}: {exc}") from exc

        channel_ownership = ChannelOwnershipManager()
        pump_control = PumpControlService(connection, channel_ownership)
        wave_execution = WaveExecutionService(pump_control)

        self.connection = connection
        self.channel_ownership = channel_ownership
        self.pump_control = pump_control
        self.wave_execution = wave_execution
        # app.py: seed_driver_frequencies() happens right after the board object is built.
        pump_control.seed_driver_frequencies(
            {d["driver_index"]: int(d["frequency"]) for d in self.drivers}
        )

        # app.py: the flow-sensor detection loop runs on its own thread, named per port.
        initializer = Thread(
            target=connection.initialize_liquid_flow,
            name=f"flow-sensor-init-{self.port}",
            daemon=True,
        )
        connection.attach_initializer(initializer)
        initializer.start()
        self._initializer = initializer

    def wait_for_initializer(self, timeout: float = 10.0) -> None:
        """Test helper: wait until the flow-sensor detection reports STREAMING.

        The initializer thread then parks in its watchdog loop, so joining it would
        wait for the full timeout. Waiting for the state gives a settled byte order.
        """
        if self.connection is None:
            return
        end = time.monotonic() + timeout
        while self.connection.state != STREAMING and time.monotonic() < end:
            time.sleep(0.01)
        if self.connection.state != STREAMING:
            raise BoardSessionError(f"Flow sensor did not stream within {timeout} s.")

    @property
    def firmware(self) -> str:
        """app.py refresh_firmware_display(): the reply arrives some time after open()."""
        reply = str(getattr(self.connection, "firmware", "")).strip()
        if reply and reply.lower() != "unknown":
            self._firmware = reply.removeprefix("Multiboard ")
        return self._firmware

    # -- lookups -------------------------------------------------------------

    def _require_open(self) -> None:
        if self.pump_control is None:
            raise BoardSessionError("Board is not connected.")

    def driver(self, index: int) -> dict:
        for driver in self.drivers:
            if driver["driver_index"] == index:
                return driver
        raise BoardSessionError(f"Unknown driver F{index}.")

    def channel(self, number: int) -> tuple[dict, dict]:
        for driver in self.drivers:
            for channel in driver["channels"]:
                if channel["channel"] == number:
                    return driver, channel
        raise BoardSessionError(f"Unknown channel CH{number}.")

    def owner_kind(self, number: int) -> str | None:
        owner = self.channel_ownership.get(number) if self.channel_ownership else None
        return None if owner is None else owner.kind

    def sync_frequencies(self) -> None:
        """Pumps._sync_runtime_states(): the pump service knows the frequency actually sent."""
        for driver in self.drivers:
            driver["frequency"] = self.pump_control.get_driver_frequency(driver["driver_index"])

    # -- pumps ---------------------------------------------------------------

    def start_manual(self, channel: int) -> PumpOperationResult:
        """Mirror of update_pump_enabled(channel, True) in the Pumps page."""
        driver, state = self.channel(channel)
        with self._lock:
            self._require_open()
            if self.owner_kind(channel) == "waveform":
                raise BoardSessionError(f"A waveform is running on CH{channel}. Stop it first.")
            self.sync_frequencies()  # a finished wave leaves its own frequency on the driver
            result = self.pump_control.start_manual(
                driver["driver_index"],
                driver["frequency"],
                driver["waveform"],
                channel,
                state["amplitude"],
            )
            self._apply_result(state, result, desired=True)
        return result

    def stop_manual(self, channel: int) -> PumpOperationResult:
        """Mirror of update_pump_enabled(channel, False) in the Pumps page."""
        _, state = self.channel(channel)
        with self._lock:
            self._require_open()
            if self.owner_kind(channel) == "waveform":
                raise BoardSessionError(f"A waveform is running on CH{channel}. Stop it first.")
            result = self.pump_control.stop_manual(channel)
            self._apply_result(state, result, desired=False)
        return result

    @staticmethod
    def _apply_result(state: dict, result: PumpOperationResult, desired: bool) -> None:
        # Pumps._pump_result
        if result.success:
            state["enabled"] = desired
            state["hardware_state"] = "on" if desired else "off"
        elif result.hardware_state == "unknown":
            # An unconfirmed start/stop is potentially ON: the user gets a deliberate OFF retry.
            state["hardware_state"] = "unknown"
            state["enabled"] = True

    def set_amplitude(self, channel: int, value: int) -> str:
        """Mirror of update_amplitude(). Returns an error message, or "" on success."""
        driver, state = self.channel(channel)
        _check_range(driver["driver_index"], "amplitude", value)
        with self._lock:
            self._require_open()
            owner = self.owner_kind(channel)
            if owner == "waveform":
                raise BoardSessionError(f"A waveform is running on CH{channel}. Stop it first.")
            if owner is None and not state["enabled"]:
                state["amplitude"] = value  # staged: nothing is sent while the channel is off
                return ""
            if owner != "manual":
                return f"CH{channel} is not under manual control."
            result = self.pump_control.set_manual_amplitude(driver["driver_index"], channel, value)
            if result.success:
                state["amplitude"] = value
                return ""
            if result.hardware_state == "unknown":
                state["hardware_state"] = "unknown"
            return result.message

    def set_frequency(self, driver_index: int, value: int) -> str:
        """Mirror of update_frequency(): a live, acknowledged F<d> write."""
        driver = self.driver(driver_index)
        _check_range(driver_index, "frequency", value)
        with self._lock:
            self._require_open()
            if not self.pump_control.set_driver_frequency(driver_index, value):
                return "The board did not acknowledge the frequency."
            driver["frequency"] = value
        return ""

    def set_waveform(self, driver_index: int, waveform: str) -> str:
        """Mirror of update_waveform(): only while every channel of the driver is free."""
        driver = self.driver(driver_index)
        with self._lock:
            self._require_open()
            if any(self.owner_kind(c["channel"]) is not None for c in driver["channels"]):
                return "Stop every channel of this driver before changing the wave shape."
            if not capabilities_for_driver_index(driver_index, get_driver_config()).supports_carrier_waveform:
                return "This driver has no wave shape setting."
            if not self.pump_control.set_driver_waveform(driver_index, waveform):
                return "The board did not acknowledge the wave shape."
            driver["waveform"] = waveform
        return ""

    def stop_all(self) -> str:
        """Mirror of Pumps.stop_all(): stop waves, then the global POFF.

        POFF never waits for a running transaction. But a start that is still sending could
        switch its pump on after that POFF, so in that case stop again once it has finished.
        """
        idle = self._lock.acquire(blocking=False)
        if not idle:
            self._stop_outputs()
            self._lock.acquire()
        try:
            return self._stop_outputs()
        finally:
            self._lock.release()

    def _stop_outputs(self) -> str:
        self._require_open()
        self.wave_execution.stop_all(timeout=2.0)
        result = self.connection.send_sequence(("POFF",), timeout=1.0)
        if not result.success:
            return result.message or "The board did not acknowledge POFF."
        self.channel_ownership.force_release_all()
        for driver in self.drivers:
            for channel in driver["channels"]:
                channel["enabled"] = False
                channel["hardware_state"] = "off"
        return ""

    # -- waves ---------------------------------------------------------------

    def start_wave(self, definition: WaveformDefinition, channel: int) -> None:
        """Mirror of Waveform._on_test(). Raises ValueError/RuntimeError with the reason."""
        driver, _ = self.channel(channel)
        compatibility = check_compatibility(definition, channel)
        if not compatibility.valid:
            raise BoardSessionError(compatibility.reason)
        with self._lock:
            self._require_open()
            self.wave_execution.start(definition, channel, carrier_waveform=driver["waveform"])

    def stop_wave(self, channel: int) -> None:
        self._require_open()
        self.wave_execution.stop(channel)

    # -- state ---------------------------------------------------------------

    def snapshot(self) -> dict:
        self._require_open()
        channels = []
        frequencies = {}
        self.sync_frequencies()
        for driver in self.drivers:
            index = driver["driver_index"]
            frequencies[str(index)] = {"frequency": driver["frequency"], "waveform": driver["waveform"]}
            for state in driver["channels"]:
                number = state["channel"]
                owner = self.owner_kind(number)
                wave = self.wave_execution.state(number)
                on = True if owner == "waveform" else state["enabled"]
                channels.append({
                    "channel": number,
                    "amplitude": state["amplitude"],
                    "on": on,
                    "hardwareState": state["hardware_state"],
                    "owner": owner,
                    "wave": None if wave is None else {
                        "name": wave.waveform_name,
                        "status": wave.status,
                        "step": wave.current_step,
                        "steps": wave.total_steps,
                        "vpp": wave.current_vpp,
                        "message": wave.message,
                    },
                })
        channels.sort(key=lambda item: item["channel"])
        return {
            "name": self.name,
            "port": self.port,
            "firmware": self.firmware,
            "drivers": frequencies,
            "channels": channels,
        }

    def is_idle(self) -> bool:
        """app.py _session_runtime_is_idle() for one board."""
        if self.channel_ownership is not None and not self.channel_ownership.all_free:
            return False
        return not any(c["enabled"] for d in self.drivers for c in d["channels"])

    # -- disconnect ----------------------------------------------------------

    def close(self) -> None:
        """Mirror of app.py disconnect_board(). Raises if the board did not confirm POFF."""
        with self._lock:  # let a running start finish, so nothing is sent after POFF
            self._close()

    def _close(self) -> None:
        if self.connection is None:
            return
        if self.wave_execution is not None:
            # Stop timed wave workers before closing the serial transport.
            self.wave_execution.stop_all(timeout=2.0)
        try:
            if self.connection.close() is False:
                raise BoardSessionError(
                    "The board did not acknowledge POFF. The board remains connected so you can retry safely."
                )
        except BoardSessionError:
            raise
        except Exception as exc:
            raise BoardSessionError(f"The board could not be stopped safely: {exc}") from exc
        if self.wave_execution is not None:
            # Only a confirmed closed connection may forcibly clear ownership.
            self.wave_execution.force_release_after_disconnect()
        self.connection = None
        self.channel_ownership = None
        self.pump_control = None
        self.wave_execution = None


def _check_range(driver_index: int, kind: str, value: int) -> None:
    capability = capabilities_for_driver_index(driver_index, get_driver_config())
    low, high = capability.frequency_limits if kind == "frequency" else capability.amplitude_limits
    if type(value) is not int or not low <= value <= high:
        raise BoardSessionError(f"F{driver_index} {kind} must be between {low} and {high}.")
