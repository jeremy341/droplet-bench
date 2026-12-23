/* The page settings a session file keeps, in the shape the previous app wrote. */
import { readSensorSettings, writeSensorSettings } from "../sensors/model";
import { selectFromSession, sessionWaveState } from "../wave/store";

export function collectUiState(ports: string[]) {
  const sensors = readSensorSettings();
  return {
    sensors: {
      // The previous app kept one selection per board.
      selected_measurement_sets: Object.fromEntries(ports.map((port) => [port, sensors.selected])),
      hide_inactive: sensors.hideInactive,
      sample_rate: `${sensors.sampleRate} sec`,
      log_path: sensors.logPath,
    },
    wave: sessionWaveState(),
  };
}

export function applyUiState(state: Record<string, unknown>) {
  const sensors = (state.sensors ?? {}) as { sample_rate?: string; log_path?: string; selected_measurement_sets?: Record<string, string[]>; hide_inactive?: boolean };
  const selected = Object.values(sensors.selected_measurement_sets ?? {})[0];
  writeSensorSettings({
    ...(sensors.sample_rate ? { sampleRate: String(parseFloat(sensors.sample_rate)) } : {}),
    ...(typeof sensors.log_path === "string" && sensors.log_path ? { logPath: sensors.log_path } : {}),
    ...(Array.isArray(selected) ? { selected: selected.slice(0, 2) } : {}),
    ...(typeof sensors.hide_inactive === "boolean" ? { hideInactive: sensors.hide_inactive } : {}),
  });
  selectFromSession((state.wave ?? {}) as { editor_waveform_id?: string | null; test_channel?: number });
}
