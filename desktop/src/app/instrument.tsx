/*
 * Shared instrument state read by the top bar and the pages. It mirrors the adapter's /api/state.
 * With no adapter or no board, `board` is null and nothing is invented.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { api, post, type AppState, type BoardState } from "./api";
import { applyLayout } from "../pages/pumps/drivers";

export type AdapterState =
  | { state: "connecting" }
  | { state: "online"; version: string }
  | { state: "offline"; error: string };

export interface Instrument {
  adapter: AdapterState;
  data: AppState | null;
  /** The active board, or null. */
  board: BoardState | null;
  output: "unknown" | "off" | "on";
  stopAll: (() => void) | null;
  /** The last refused or failed action, until dismissed. */
  error: string | null;
  dismissError: () => void;
  /** POST an action, show its reason if it fails, then refresh. Resolves to the reply or null. */
  run: <T = { ok: boolean }>(path: string, body?: object) => Promise<T | null>;
}

const POLL_MS = 500;
const RETRY_MS = 3000;

const InstrumentContext = createContext<Instrument>(null as unknown as Instrument);

export function InstrumentProvider({ children }: { children: ReactNode }) {
  const [adapter, setAdapter] = useState<AdapterState>({ state: "connecting" });
  const [data, setData] = useState<AppState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const version = useRef("");
  // Replies can arrive out of order; only the newest request may set the state.
  const sequence = useRef(0);

  const refresh = useCallback(async () => {
    const mine = ++sequence.current;
    try {
      if (!version.current) version.current = (await api.health()).version;
      const next = await api.state();
      if (mine !== sequence.current) return true;
      applyLayout(next.layout);
      setData(next);
      setAdapter({ state: "online", version: version.current });
      return true;
    } catch (e) {
      if (mine !== sequence.current) return false;
      version.current = "";
      setData(null); // never show stale outputs as current
      setAdapter({ state: "offline", error: (e as Error).message });
      return false;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const poll = async () => {
      const ok = await refresh();
      if (!cancelled) timer = window.setTimeout(poll, ok ? POLL_MS : RETRY_MS);
    };
    void poll();
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [refresh]);

  const run = useCallback(async <T,>(path: string, body?: object) => {
    try {
      const reply = await post<T>(path, body);
      setError(null);
      return reply;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      await refresh();
    }
  }, [refresh]);

  const alert = data?.alert;
  useEffect(() => { if (alert) setError(alert); }, [alert]);

  const board = data?.boards.find((b) => b.port === data.activePort) ?? null;
  const anyOn = data?.boards.some((b) => b.channels.some((c) => c.on));
  const unsure = data?.boards.some((b) => b.channels.some((c) => c.on && c.hardwareState === "unknown"));
  const output = !board || unsure ? "unknown" : anyOn ? "on" : "off";
  const stopAll = data?.boards.length ? () => void run("/api/stop-all") : null;

  return (
    <InstrumentContext.Provider value={{ adapter, data, board, output, stopAll, error, dismissError: () => setError(null), run }}>
      {children}
    </InstrumentContext.Provider>
  );
}

export const useInstrument = () => useContext(InstrumentContext);
