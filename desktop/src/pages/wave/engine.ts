/*
 * Port of the generation, validation and compatibility rules in backend/waveform_engine.py.
 * Keep in step with that file; it is the authority. This only previews commanded values.
 */
import { driverFor } from "../pumps/drivers";

export const TEMPLATES = ["Triangle", "Sine", "Sawtooth", "Square"] as const;
export type Template = (typeof TEMPLATES)[number];

export const MIN_STEP_MS = 20;
export const MAX_STEP_MS = 60_000;
export const MIN_CYCLE_MS = 100;
export const MAX_CYCLE_MS = 600_000;
const MAX_LOGICAL_SAMPLES = 1_000_000;
const LEVELS = 31;
const FULL_SCALE_VPP = 250;

export interface Definition {
  name: string;
  template: Template;
  minVpp: number;
  maxVpp: number;
  incrementVpp: number;
  stepMs: number;
  cycleMs: number;
  cycles: number;
  frequencyHz: number;
}

export interface Step {
  vpp: number;
  ms: number;
}

/** Python's round(): halves go to the even neighbour. */
function roundHalfEven(x: number) {
  const low = Math.floor(x);
  const rest = x - low;
  if (rest === 0.5) return low % 2 === 0 ? low : low + 1;
  return rest < 0.5 ? low : low + 1;
}

function durations(cycleMs: number, stepMs: number): number[] {
  if (cycleMs <= 0 || stepMs <= 0) return [];
  if (cycleMs <= stepMs) return [cycleMs];
  const out: number[] = new Array(Math.floor(cycleMs / stepMs)).fill(stepMs);
  const remainder = cycleMs % stepMs;
  if (remainder) {
    if (remainder >= MIN_STEP_MS) out.push(remainder);
    else out[out.length - 1] += remainder;
  }
  return out;
}

export const samplesPerCycle = (d: Definition) => durations(d.cycleMs, d.stepMs).length;

/** Returns the reason the definition is invalid, or null. */
export function validate(d: Definition): string | null {
  const name = d.name.trim();
  if (!name) return "Waveform name cannot be empty.";
  if ([...name].length > 50) return "Waveform name must be 50 characters or fewer.";
  if (d.minVpp < 0 || d.maxVpp > 250) return "Amplitude must stay within the global 0–250 Vpp range.";
  if (d.minVpp >= d.maxVpp) return "Minimum amplitude must be lower than maximum amplitude.";
  if (d.stepMs < MIN_STEP_MS || d.stepMs > MAX_STEP_MS) return `Step duration must be between ${MIN_STEP_MS} and ${MAX_STEP_MS} ms.`;
  if (d.cycleMs < MIN_CYCLE_MS || d.cycleMs > MAX_CYCLE_MS) return `Cycle duration must be between ${MIN_CYCLE_MS / 1000} and ${MAX_CYCLE_MS / 1000} seconds.`;
  if (d.frequencyHz < 8 || d.frequencyHz > 800) return "Driver frequency must be between 8 and 800 Hz.";
  if (d.cycles < 1) return "Cycles must be at least 1.";
  if (d.template === "Triangle" || d.template === "Sawtooth") {
    if (d.incrementVpp < 1) return "Increment must be at least 1 Vpp.";
    if (d.incrementVpp > d.maxVpp - d.minVpp) return "Increment cannot be larger than the amplitude range.";
  }
  const samples = samplesPerCycle(d);
  const needed = d.template === "Triangle" || d.template === "Sine" ? 4 : 2;
  if (samples < needed) return `${d.template} requires at least ${needed} timing samples per cycle. Increase Cycle duration or reduce Step duration.`;
  if (samples * d.cycles > MAX_LOGICAL_SAMPLES) return "Waveform contains too many timing samples. Reduce Cycle duration, increase Step duration, or reduce Cycles.";
  return null;
}

function merge(steps: Step[]): Step[] {
  const out: Step[] = [];
  for (const s of steps) {
    const last = out[out.length - 1];
    if (last && last.vpp === s.vpp) last.ms += s.ms;
    else out.push({ vpp: s.vpp, ms: s.ms });
  }
  return out;
}

function requestedCycle(d: Definition): Step[] {
  const times = durations(d.cycleMs, d.stepMs);
  const count = times.length;
  const span = d.maxVpp - d.minVpp;
  const center = (d.minVpp + d.maxVpp) / 2;
  const snap = (value: number) => {
    const n = roundHalfEven(Math.max(0, value - d.minVpp) / d.incrementVpp);
    return Math.max(d.minVpp, Math.min(d.maxVpp, d.minVpp + n * d.incrementVpp));
  };
  return merge(
    times.map((ms, i) => {
      const phase = i / count;
      const vpp =
        d.template === "Triangle" ? snap(d.minVpp + span * (phase < 0.5 ? 2 * phase : 2 * (1 - phase)))
        : d.template === "Sawtooth" ? snap(d.minVpp + span * (i / Math.max(1, count - 1)))
        : d.template === "Square" ? (phase < 0.5 ? d.minVpp : d.maxVpp)
        : roundHalfEven(center - (span / 2) * Math.cos(2 * Math.PI * phase));
      return { vpp, ms };
    }),
  );
}

/** Canonical CH1–CH4 commands (5-bit levels) inside the requested range. */
function representable(minVpp: number, maxVpp: number): number[] {
  const [allowedMin, allowedMax] = driverFor(1).amplitude;
  const low = Math.max(minVpp, allowedMin);
  const high = Math.min(maxVpp, allowedMax);
  const out: number[] = [];
  if (low > high) return out;
  for (let level = 1; level <= LEVELS; level++) {
    const command = Math.min(allowedMax, Math.max(allowedMin, Math.ceil((level * FULL_SCALE_VPP) / LEVELS)));
    if (command >= low && command <= high && !out.includes(command)) out.push(command);
  }
  return out;
}

export interface Compatibility {
  ok: boolean;
  reason: string;
}

export function compatibility(d: Definition, channel: number): Compatibility {
  const invalid = validate(d);
  if (invalid) return { ok: false, reason: invalid };
  const driver = driverFor(channel);
  const [min, max] = driver.amplitude;
  const [fMin, fMax] = driver.frequency;
  const no = (reason: string) => ({ ok: false, reason: `Incompatible with CH${channel} · ${reason}` });
  const fits = d.minVpp >= min && d.maxVpp <= max;
  if (fits && (d.frequencyHz < fMin || d.frequencyHz > fMax)) return no(`Requires ${d.frequencyHz} Hz · Allowed ${fMin}–${fMax} Hz`);
  if (!fits) return no(`Requires ${d.minVpp}–${d.maxVpp} Vpp · Allowed ${min}–${max} Vpp`);
  if (driver.quantization === "highdriver4_5bit") {
    if (representable(d.minVpp, d.maxVpp).length < 2) return no(`The requested ${d.minVpp}–${d.maxVpp} Vpp range does not contain two usable mp-Highdriver4 5-bit levels`);
    return { ok: true, reason: `Compatible with CH${channel} · Allowed range ${min}–${max} Vpp · 5-bit amplitude quantization active` };
  }
  return { ok: true, reason: `Compatible with CH${channel} · ${driver.name} · Allowed range ${min}–${max} Vpp${driver.bits === 8 ? " · 8-bit internal amplitude control" : ""}` };
}

function quantize(d: Definition, steps: Step[]): Step[] {
  const levels = representable(d.minVpp, d.maxVpp);
  // Levels ascend, so keeping the first of two equally near ones picks the lower, as the engine does.
  return merge(steps.map((s) => ({ vpp: levels.reduce((best, v) => (Math.abs(v - s.vpp) < Math.abs(best - s.vpp) ? v : best)), ms: s.ms })));
}

export interface Generated {
  /** The full effective command sequence. */
  steps: Step[];
  stepsPerCycle: number;
  cycleMs: number;
  totalMs: number;
  waveHz: number;
}

/** Only call for a compatible definition. */
export function generate(d: Definition, channel: number): Generated {
  const hd4 = driverFor(channel).quantization === "highdriver4_5bit";
  const requested = requestedCycle(d);
  const cycle = hd4 ? quantize(d, requested) : requested;
  const repeated: Step[] = [];
  for (let n = 0; n < d.cycles; n++) for (const s of requested) repeated.push(s);
  const full = merge(repeated);
  const steps = hd4 ? quantize(d, full) : full;
  const cycleMs = cycle.reduce((sum, s) => sum + s.ms, 0);
  return {
    steps,
    stepsPerCycle: cycle.length,
    cycleMs,
    totalMs: steps.reduce((sum, s) => sum + s.ms, 0),
    waveHz: cycleMs > 0 ? 1000 / cycleMs : 0,
  };
}
