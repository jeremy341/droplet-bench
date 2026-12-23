/*
 * The pump controls of the Pumps page and the Workspace panel.
 * With a board, values are the adapter's; a drag is shown locally and sent on release.
 * Without one, they edit local setpoints and no output can be switched.
 */
import { useState } from "react";
import type { ChannelState } from "../../app/api";
import { useInstrument } from "../../app/instrument";
import { CARRIER_SHAPES, DRIVERS, type CarrierShape, type Driver } from "./drivers";
import { useSetpoints } from "./setpoints";

export interface DriverControls {
  driver: Driver;
  frequency: number;
  shape: CarrierShape;
  amplitude: Record<number, number>;
  /** null per channel when no board is connected. */
  channels: Record<number, ChannelState | null>;
  /** A channel of this driver is running, so the wave shape cannot change. */
  busy: boolean;
  previewFrequency: (v: number) => void;
  commitFrequency: (v: number) => void;
  setShape: (v: CarrierShape) => void;
  previewAmplitude: (channel: number, v: number) => void;
  commitAmplitude: (channel: number, v: number) => void;
  toggle: (channel: number, on: boolean) => void;
}

export function useOutputs(): DriverControls[] {
  const { board, data, run } = useInstrument();
  const [setpoints, setSetpoints] = useSetpoints();
  // Values being dragged or in flight, keyed "f<driver>" / "a<channel>".
  const [pending, setPending] = useState<Record<string, number>>({});

  const drop = (key: string) => setPending(({ [key]: _, ...rest }) => rest);
  const send = async (key: string, path: string, body: object) => {
    await run(path, body);
    drop(key); // the refreshed board state is now the truth, accepted or not
  };

  return DRIVERS.map((fallback, slot) => {
    const layout = data?.layout.find((l) => l.index === fallback.index);
    const driver: Driver = layout
      ? { ...fallback, name: layout.name, channels: layout.channels, frequency: layout.frequency, amplitude: layout.amplitude, carrier: layout.carrier }
      : fallback;
    const local = setpoints[slot];
    const live = board?.drivers[String(driver.index)];
    const channels = Object.fromEntries(driver.channels.map((c) => [c, board?.channels.find((s) => s.channel === c) ?? null]));
    const editLocal = (patch: Partial<typeof local>) => setSetpoints((all) => all.map((s, n) => (n === slot ? { ...s, ...patch } : s)));
    const fKey = `f${driver.index}`;
    return {
      driver,
      channels,
      frequency: pending[fKey] ?? live?.frequency ?? local.frequency,
      shape: CARRIER_SHAPES.find((s) => s === live?.waveform) ?? local.shape,
      amplitude: Object.fromEntries(driver.channels.map((c) => [c, pending[`a${c}`] ?? channels[c]?.amplitude ?? local.amplitude[c]])),
      busy: driver.channels.some((c) => channels[c]?.owner != null),
      previewFrequency: (v) => (board ? setPending((p) => ({ ...p, [fKey]: Math.round(v) })) : editLocal({ frequency: Math.round(v) })),
      commitFrequency: (v) => {
        if (!board) return;
        if (Math.round(v) === live?.frequency) return drop(fKey);
        void send(fKey, "/api/driver/frequency", { port: board.port, driver: driver.index, value: Math.round(v) });
      },
      setShape: (waveform) => {
        if (!board) return editLocal({ shape: waveform });
        void run("/api/driver/waveform", { port: board.port, driver: driver.index, waveform });
      },
      previewAmplitude: (c, v) =>
        board ? setPending((p) => ({ ...p, [`a${c}`]: Math.round(v) })) : editLocal({ amplitude: { ...local.amplitude, [c]: Math.round(v) } }),
      commitAmplitude: (c, v) => {
        if (!board) return;
        if (Math.round(v) === channels[c]?.amplitude) return drop(`a${c}`);
        void send(`a${c}`, "/api/pump/amplitude", { port: board.port, channel: c, value: Math.round(v) });
      },
      toggle: (c, on) => { if (board) void run("/api/pump", { port: board.port, channel: c, on }); },
    };
  });
}
