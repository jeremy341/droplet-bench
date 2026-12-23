// Client for the local Python adapter. The adapter binds to loopback only.
// Base URL comes from Vite env in dev and defaults to the adapter's fixed dev port.
export const BASE = (import.meta.env.VITE_ADAPTER_URL as string | undefined) ?? "http://127.0.0.1:8765";

export interface SerialPortInfo {
  device: string;
  description: string;
}

export interface ChannelState {
  channel: number;
  amplitude: number;
  on: boolean;
  hardwareState: "on" | "off" | "unknown";
  owner: "manual" | "waveform" | null;
  wave: { name: string; status: string; step: number; steps: number; vpp: number | null; message: string } | null;
}

export interface BoardState {
  name: string;
  port: string;
  firmware: string;
  drivers: Record<string, { frequency: number; waveform: string }>;
  channels: ChannelState[];
  sensors: { status: string; detected: string[]; latest: Record<string, number>; volumeUl: Record<string, number> };
}

export interface DriverLayout {
  index: 0 | 1 | 2;
  name: string;
  type: string;
  channels: number[];
  frequency: [number, number];
  amplitude: [number, number];
  carrier: boolean;
  quantization: "highdriver4_5bit" | "integer_vpp";
  bits: number | null;
}

export interface AppState {
  boards: BoardState[];
  activePort: string | null;
  layout: DriverLayout[];
  logging: { path: string; status: string; error: string | null; dropped: number } | null;
  defaultLogPath: string;
  sessions: string[];
  session: string | null;
  activity: { at: string; text: string }[];
  alert: string | null;
}

export interface WaveDefinitionJson {
  id?: string;
  name: string;
  template: string;
  minVpp: number;
  maxVpp: number;
  incrementVpp: number;
  stepMs: number;
  cycleMs: number;
  cycles: number;
  frequencyHz: number;
}

export interface CameraState {
  running: boolean;
  device: number | null;
  devices: { index: number; label: string }[];
  settings: { resolution: [number, number]; fps: number; autoExposure: boolean; exposure: number; brightness: number; led: boolean };
  liveFps: number;
  ledSupported: boolean;
  recording: string | null;
  lastCapture: string | null;
  error: string;
  controlError: string;
}

export interface AnalyticsState {
  video: { path: string; name: string; width: number; height: number; fps: number; frames: number } | null;
  config: {
    umPerPx: number | null;
    scaleSource: string;
    roi: [number, number, number, number];
    flow: [number, number] | null;
    minAreaPx: number | null;
    maxAreaPx: number | null;
    backgroundSamples: number;
  } | null;
  running: boolean;
  progress: { done: number; total: number };
  error: string;
  lastExport: string;
  resultId: string | null;
  complete: boolean | null;
}

export interface Measurement {
  droplet_id: number;
  timestamp_s: number;
  frame_index: number;
  length_px: number | null;
  width_px: number | null;
  area_px2: number | null;
  aspect_ratio: number | null;
  velocity_px_s: number | null;
  spacing_px: number | null;
  method: string;
  valid: boolean;
  rejection_reason: string;
  length_um: number | null;
  width_um: number | null;
  velocity_mm_s: number | null;
  spacing_um: number | null;
  confidence_score: number | null;
  observation_count: number;
  geometry_variation: number | null;
}

export interface AnalyticsResults {
  summary: {
    total_droplets: number;
    valid_droplets: number;
    mean_length_px: number | null;
    mean_length_um: number | null;
    generation_rate_s: number | null;
  } | null;
  measurements: Measurement[];
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, init);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `${path} failed with HTTP ${res.status}`);
  return body as T;
}

const get = <T>(path: string) => request<T>(path, { headers: { Accept: "application/json" } });

/** Every state-changing call. Rejects with the adapter's own reason. */
export const post = <T = { ok: boolean }>(path: string, body: object = {}) =>
  request<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const api = {
  ports: () => get<{ ports: SerialPortInfo[] }>("/api/ports"),
  token: () => get<{ token: string }>("/api/token"),
  health: () => get<{ ok: boolean; version: string }>("/api/health"),
  state: () => get<AppState>("/api/state"),
  waveforms: () => get<{ waveforms: (WaveDefinitionJson & { id: string })[] }>("/api/waveforms"),
  history: (port: string, sensor: string, since: number) =>
    get<{ points: [number, number][] }>(`/api/sensors/history?port=${encodeURIComponent(port)}&sensor=${sensor}&since=${since}`),
  camera: () => get<CameraState>("/api/camera"),
  analytics: () => get<AnalyticsState>("/api/analytics"),
  analyticsResults: () => get<AnalyticsResults>("/api/analytics/results"),
  videos: () => get<{ videos: { path: string; name: string }[] }>("/api/analytics/videos"),
};
