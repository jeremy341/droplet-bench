/* Run or stop the edited waveform on one channel. */
import { useInstrument } from "../../app/instrument";
import type { Draft } from "./store";

export interface WaveTest {
  /** Why it cannot start, or null. */
  lock: string | null;
  running: boolean;
  /** One line under the buttons. */
  status: string;
  start: () => void;
  stop: () => void;
}

export function useWaveTest(draft: Draft, channel: number): WaveTest {
  const { board, run } = useInstrument();
  const state = board?.channels.find((c) => c.channel === channel);
  const running = state?.owner === "waveform";
  const lock = !board ? "No board connected" : state?.owner === "manual" || state?.on ? `CH${channel} pump is on` : running ? "Running" : null;
  const wave = state?.wave;
  const status = running && wave
    ? `Running ${wave.name} on CH${channel}: step ${wave.step} of ${wave.steps}${wave.vpp === null ? "" : `, ${wave.vpp} Vpp`}`
    : lock ?? (wave?.message || `Ready on CH${channel}`);
  return {
    lock,
    running,
    status,
    start: () => {
      if (!board) return;
      const { id, libraryId, dirty, ...definition } = draft;
      void run("/api/wave/start", { port: board.port, channel, definition: { ...definition, id: libraryId } });
    },
    stop: () => { if (board) void run("/api/wave/stop", { port: board.port, channel }); },
  };
}
