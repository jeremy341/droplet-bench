import { useEffect, useRef, useState, type ComponentType } from "react";
import { InstrumentBar } from "./InstrumentBar";
import { InstrumentProvider } from "./instrument";
import { navigate, useRoute } from "./router";
import { ROUTES, type RouteId } from "./routes";
import { Sidebar } from "./Sidebar";
import { TooltipProvider } from "../ui";

import { AnalyticsPage } from "../pages/AnalyticsPage";
import { CameraPage } from "../pages/CameraPage";
import { HomePage } from "../pages/HomePage";
import { PumpsPage } from "../pages/PumpsPage";
import { SensorsPage } from "../pages/SensorsPage";
import { ValvesPage } from "../pages/ValvesPage";
import { WavePage } from "../pages/WavePage";
import { WorkspacePage } from "../pages/WorkspacePage";

const PAGES: Record<RouteId, ComponentType> = {
  home: HomePage,
  pumps: PumpsPage,
  wave: WavePage,
  valves: ValvesPage,
  sensors: SensorsPage,
  camera: CameraPage,
  analytics: AnalyticsPage,
  workspace: WorkspacePage,
};

export function App() {
  const route = useRoute();
  const [collapsed, setCollapsed] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const main = useRef<HTMLElement>(null);
  const Current = PAGES[route];

  useEffect(() => {
    document.title = `${ROUTES.find((r) => r.id === route)!.label} · FluidicStudio`;
    main.current?.scrollTo(0, 0);
  }, [route]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey && !e.shiftKey && e.code === "Backslash") {
        e.preventDefault();
        setCollapsed((c) => !c);
      } else if (mod && !e.altKey && !e.shiftKey && e.code === "KeyK") {
        e.preventDefault();
        setCollapsed(false);
        requestAnimationFrame(() => search.current?.focus());
      } else if (e.shiftKey && !mod && !e.altKey && !(e.target as HTMLElement).closest("input, textarea, select")) {
        const hit = ROUTES.find((r) => e.code === `Digit${r.key}`);
        if (hit) {
          e.preventDefault();
          navigate(hit.id);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <InstrumentProvider>
      <TooltipProvider>
        {/* A button, not an anchor: the URL hash selects the page. */}
        <button
          type="button"
          onClick={() => main.current?.focus()}
          className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-(--bg-raised) focus:px-3 focus:py-2 focus:shadow-(--shadow-floating)"
        >
          Skip to content
        </button>
        <div className="flex h-dvh overflow-hidden bg-(--bg-app)">
          <Sidebar route={route} collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} searchRef={search} />
          <div className="flex min-w-0 flex-1 flex-col">
            <InstrumentBar />
            {/* The one scroll area: 24 px gutter, 32 px from 1280 px. */}
            <main ref={main} tabIndex={-1} className="flex min-h-0 flex-1 flex-col overflow-auto px-6 py-5 min-[1280px]:px-8 min-[1280px]:py-6">
              <Current />
            </main>
          </div>
        </div>
      </TooltipProvider>
    </InstrumentProvider>
  );
}
