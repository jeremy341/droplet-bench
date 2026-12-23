import { useEffect, useState } from "react";
import { CHART_COLORS } from "../../ui";

export interface Measurement {
  id: string;
  label: string;
  unit: string;
  color: string;
  /** Shown while "Hide inactive" is on. The fallback inventory of the legacy page. */
  active: boolean;
}

// Ids, labels and units mirror SENSORS in backend/protocol.py.
export const MEASUREMENTS: Measurement[] = [
  ["liquid_flow", "Liquid flow rate", "µL/min"],
  ["pressure", "Pressure", "mbar"],
  ["gas_flow", "Gas flow rate", "mL/min"],
  ["analog_1", "Analog 1", "raw"],
  ["analog_2", "Analog 2", "raw"],
  ["analog_3", "Analog 3", "raw"],
  ["thermal_conductivity", "Thermal conductivity", "raw"],
  ["co2", "CO2", "ppm"],
  ["voc", "VOC", "raw"],
].map(([id, label, unit], i) => ({ id, label, unit, color: CHART_COLORS[i % CHART_COLORS.length], active: i < 2 }));

/** One plot per selected measurement, so two stays readable. */
export const MAX_SELECTED = 2;

export const WINDOWS = [
  { value: "30", label: "30 s" },
  { value: "120", label: "2 min" },
  { value: "600", label: "10 min" },
];

export const SAMPLE_RATES = ["1", "2", "3", "5", "10"].map((s) => ({ value: s, label: `${s} s` }));

export interface SensorSettings {
  selected: string[];
  window: string;
  hideInactive: boolean;
  logPath: string;
  sampleRate: string;
}

// Module scope: survives route changes. An empty log path means the adapter's default folder.
let cache: SensorSettings = {
  selected: ["liquid_flow"],
  window: "30",
  hideInactive: false,
  logPath: "",
  sampleRate: "1",
};

export const readSensorSettings = () => cache;
const listeners = new Set<(next: SensorSettings) => void>();
export function writeSensorSettings(patch: Partial<SensorSettings>) {
  cache = { ...cache, ...patch };
  listeners.forEach((listener) => listener(cache));
}

export function useSensorSettings() {
  const [settings, set] = useState(cache);
  useEffect(() => {
    listeners.add(set);
    return () => void listeners.delete(set);
  }, []);
  return [settings, writeSensorSettings] as const;
}
