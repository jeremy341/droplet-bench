/* Buffered history of the plotted sensors, fetched from the adapter while a page shows them. */
import { useEffect, useState } from "react";
import { api } from "../../app/api";
import { useInstrument } from "../../app/instrument";
import { CHART_COLORS, type Series } from "../../ui";

const KEEP_SECONDS = 600;
/** A longer silence than this is a dropout: the line breaks instead of bridging it. */
const GAP_SECONDS = 2;
const MAX_POINTS = 600;

type Points = [time: number, value: number][];

// Kept across page changes so a plot does not restart from nothing.
const buffers = new Map<string, Points>();

export function useSensorHistory(sensors: string[], paused: boolean) {
  const { data } = useInstrument();
  const ports = data?.boards.map((b) => b.port) ?? [];
  const wanted = ports.flatMap((port) => sensors.map((sensor) => `${port}|${sensor}`)).join(",");
  const [snapshot, setSnapshot] = useState<{ at: number; buffers: Map<string, Points> }>({ at: Date.now() / 1000, buffers: new Map(buffers) });

  useEffect(() => {
    if (paused || !wanted) return;
    let cancelled = false;
    let timer: number | undefined;
    const poll = async () => {
      await Promise.all(wanted.split(",").map(async (key) => {
        const [port, sensor] = key.split("|");
        const have = buffers.get(key) ?? [];
        try {
          const { points } = await api.history(port, sensor, have.length ? have[have.length - 1][0] : 0);
          const last = buffers.get(key) ?? [];
          const newest = last.length ? last[last.length - 1][0] : 0;
          const next = [...last, ...points.filter((p) => p[0] > newest)];
          const cut = Date.now() / 1000 - KEEP_SECONDS;
          buffers.set(key, next.filter((p) => p[0] >= cut));
        } catch {
          /* the status bar already reports a lost adapter */
        }
      }));
      if (cancelled) return;
      setSnapshot({ at: Date.now() / 1000, buffers: new Map(buffers) });
      timer = window.setTimeout(poll, 500);
    };
    void poll();
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [wanted, paused]);

  /** One series per board, split at dropouts, with x in seconds before now. */
  const seriesFor = (sensor: string, windowSeconds: number): Series[] =>
    (data?.boards ?? []).flatMap((board, i) => {
      const all = snapshot.buffers.get(`${board.port}|${sensor}`) ?? [];
      const shown = all.filter((p) => p[0] >= snapshot.at - windowSeconds);
      const step = Math.max(1, Math.ceil(shown.length / MAX_POINTS));
      const pieces: Points[] = [];
      let previous = -Infinity;
      shown.forEach((point, n) => {
        const gap = point[0] - previous > GAP_SECONDS;
        const keep = gap || n % step === 0 || n === shown.length - 1;
        if (gap) pieces.push([]);
        if (keep) pieces[pieces.length - 1].push([point[0] - snapshot.at, point[1]]);
        previous = point[0];
      });
      return pieces.map((points, piece) => ({
        label: board.name,
        color: CHART_COLORS[i % CHART_COLORS.length],
        continuation: piece > 0,
        points,
      }));
    });

  return seriesFor;
}
