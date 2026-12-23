/* Analysis state from the adapter, the frame position, and the drawing tool in use. */
import { useCallback, useEffect, useState } from "react";
import { api, BASE, type AnalyticsResults, type AnalyticsState } from "../../app/api";
import { useInstrument } from "../../app/instrument";

export type Tool = "region" | "flow" | "reference" | null;
type Point = [number, number];

export interface Analytics {
  state: AnalyticsState | null;
  results: AnalyticsResults;
  videos: { path: string; name: string }[];
  frame: number;
  setFrame: (index: number) => void;
  playing: boolean;
  setPlaying: (next: boolean) => void;
  tool: Tool;
  setTool: (tool: Tool) => void;
  /** Address of the current frame picture with overlays, or null. */
  frameUrl: string | null;
  load: (path: string) => Promise<void>;
  analyze: () => void;
  stop: () => void;
  exportCsv: () => void;
  openFolder: () => void;
  configure: (changes: object) => void;
  /** A line or rectangle drawn on the frame, in 0..1 image coordinates. */
  draw: (from: Point, to: Point, knownLengthUm: number) => void;
}

const NONE: AnalyticsResults = { summary: null, measurements: [] };

export function useAnalytics(): Analytics {
  const { adapter, run } = useInstrument();
  const online = adapter.state === "online";
  const [state, setState] = useState<AnalyticsState | null>(null);
  const [results, setResults] = useState<AnalyticsResults>(NONE);
  const [videos, setVideos] = useState<{ path: string; name: string }[]>([]);
  const [token, setToken] = useState("");
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [tool, setTool] = useState<Tool>(null);

  const refresh = useCallback(() => api.analytics().then(setState).catch(() => setState(null)), []);

  useEffect(() => {
    if (!online) return setState(null);
    api.token().then((r) => setToken(r.token)).catch(() => {});
    api.videos().then((r) => setVideos(r.videos)).catch(() => setVideos([]));
    void refresh();
    const timer = window.setInterval(refresh, 700);
    return () => window.clearInterval(timer);
  }, [online, refresh]);

  const resultId = state?.resultId ?? null;
  useEffect(() => {
    if (!resultId) return setResults(NONE);
    api.analyticsResults().then(setResults).catch(() => setResults(NONE));
  }, [resultId]);

  const video = state?.video ?? null;
  const frames = video?.frames ?? 0;
  const fps = video?.fps || 10;
  useEffect(() => {
    if (!playing || frames < 2) return;
    // At most 10 pictures a second; faster recordings skip frames to keep real time.
    const rate = Math.min(10, fps);
    const step = Math.max(1, Math.round(fps / rate));
    const timer = window.setInterval(() => setFrame((n) => (n + step >= frames ? 0 : n + step)), 1000 / rate);
    return () => window.clearInterval(timer);
  }, [playing, frames, fps]);

  useEffect(() => { setFrame(0); setPlaying(false); setTool(null); }, [video?.path]);

  const act = async (path: string, body?: object) => {
    const reply = await run(path, body);
    await refresh();
    return reply;
  };
  const configure = (changes: object) => void act("/api/analytics/config", changes);
  // The picture changes with the frame, the setup and the result.
  const version = encodeURIComponent(`${video?.path}|${resultId}|${JSON.stringify(state?.config)}`);

  return {
    state, results, videos, frame, setFrame, playing, setPlaying, tool, setTool,
    frameUrl: video && token ? `${BASE}/api/analytics/frame?t=${encodeURIComponent(token)}&index=${frame}&v=${version}` : null,
    load: async (path) => { await act("/api/analytics/load", { path }); },
    analyze: () => { setPlaying(false); void act("/api/analytics/start"); },
    stop: () => void act("/api/analytics/stop"),
    exportCsv: () => void act("/api/analytics/export"),
    openFolder: () => void act("/api/folder", { which: "captures" }),
    configure,
    draw: (from, to, knownLengthUm) => {
      if (tool === "reference") configure({ calibration: { mode: "reference", line: [from, to], knownLengthUm } });
      else if (tool === "flow") configure({ flow: [from, to] });
      else if (tool === "region") {
        const w = Math.abs(to[0] - from[0]);
        const h = Math.abs(to[1] - from[1]);
        if (w > 0.01 && h > 0.01) configure({ roi: [Math.min(from[0], to[0]), Math.min(from[1], to[1]), w, h] });
      }
      setTool(null);
    },
  };
}
