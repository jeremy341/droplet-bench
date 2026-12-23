/* Camera state and actions, polled while the Camera page or panel is open. */
import { useCallback, useEffect, useState } from "react";
import { api, BASE, type CameraState } from "../../app/api";
import { useInstrument } from "../../app/instrument";

export interface Camera {
  state: CameraState | null;
  /** MJPEG address while running, else null. */
  stream: string | null;
  selected: number | null;
  select: (index: number) => void;
  refreshDevices: () => void;
  start: () => void;
  stop: () => void;
  set: (changes: Partial<CameraState["settings"]>) => void;
  photo: () => void;
  record: () => void;
  stopRecording: () => void;
  openFolder: () => void;
}

export function useCamera(): Camera {
  const { adapter, run } = useInstrument();
  const [state, setState] = useState<CameraState | null>(null);
  const [token, setToken] = useState("");
  const [choice, setChoice] = useState<number | null>(null);
  // A new address after each start, so the picture does not stay on a closed stream.
  const [session, setSession] = useState(0);
  const online = adapter.state === "online";

  const refresh = useCallback(() => api.camera().then(setState).catch(() => setState(null)), []);

  useEffect(() => {
    if (!online) return setState(null);
    api.token().then((r) => setToken(r.token)).catch(() => {});
    void refresh();
    const timer = window.setInterval(refresh, 1000);
    return () => window.clearInterval(timer);
  }, [online, refresh]);

  const act = useCallback(async (path: string, body?: object) => {
    const reply = await run(path, body);
    await refresh();
    return reply;
  }, [run, refresh]);

  const selected = state?.running ? state.device : (choice ?? state?.devices[0]?.index ?? null);
  return {
    state,
    selected,
    stream: state?.running && token ? `${BASE}/api/camera/stream?t=${encodeURIComponent(token)}&s=${session}` : null,
    select: setChoice,
    refreshDevices: () => void act("/api/camera/refresh"),
    start: async () => {
      if (selected === null) return;
      await act("/api/camera/start", { index: selected });
      setSession((n) => n + 1);
    },
    stop: () => void act("/api/camera/stop"),
    set: (changes) => void act("/api/camera/settings", changes),
    photo: () => void act("/api/camera/photo"),
    record: () => void act("/api/camera/record/start"),
    stopRecording: () => void act("/api/camera/record/stop"),
    openFolder: () => void act("/api/folder", { which: "captures" }),
  };
}
