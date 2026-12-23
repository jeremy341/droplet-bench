/*
 * Fixed Multiboard layout and limits, copied from backend/driver_capabilities.py, protocol.py and
 * the legacy app's driver defaults. CH5 is the shipped default in data/driver_config.json
 * (lowdriver); the adapter cannot read that file yet.
 */
export type DriverIndex = 0 | 1 | 2;

export interface Driver {
  index: DriverIndex;
  name: string;
  channels: number[];
  amplitude: [min: number, max: number];
  frequency: [min: number, max: number];
  /** Has the CS<d> carrier-shape command. */
  carrier: boolean;
  quantization: "highdriver4_5bit" | "integer_vpp";
  /** amplitude_control_bits */
  bits: number | null;
}

export const DRIVERS: Driver[] = [
  { index: 0, name: "mp-Highdriver4", channels: [1, 2, 3, 4], amplitude: [10, 250], frequency: [50, 800], carrier: true, quantization: "highdriver4_5bit", bits: 5 },
  { index: 1, name: "mp-Lowdriver", channels: [5], amplitude: [0, 150], frequency: [8, 800], carrier: false, quantization: "integer_vpp", bits: 8 },
  { index: 2, name: "mp-Driver", channels: [6], amplitude: [85, 250], frequency: [25, 226], carrier: false, quantization: "integer_vpp", bits: null },
];

export const driverFor = (channel: number) => DRIVERS.find((d) => d.channels.includes(channel))!;

/** WAVEFORM_CODES in backend/protocol.py. */
export const CARRIER_SHAPES = ["Sinus", "Sinus-Like", "Rect-Like", "Rect."] as const;
export type CarrierShape = (typeof CARRIER_SHAPES)[number];

/** Legacy defaults for every driver and channel. */
export const DEFAULT_FREQUENCY_HZ = 100;
export const DEFAULT_AMPLITUDE_VPP = 100;
