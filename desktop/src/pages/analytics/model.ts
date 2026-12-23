import { useState } from "react";

export type ScaleMode = "pixels" | "manual" | "reference";
export type Metric = "length" | "velocity" | "spacing";
export type DropletFilter = "all" | "valid" | "rejected";
export type ResultsView = "graph" | "table";
export type SetupTab = "scale" | "region" | "detection";

export interface AnalyticsSettings {
  scaleMode: ScaleMode;
  /** Legacy dialog defaults: 1 µm/px and a 100 µm reference. */
  umPerPx: number;
  knownLengthUm: number;
  metric: Metric;
  filter: DropletFilter;
  view: ResultsView;
  setupTab: SetupTab;
}

/** AnalysisConfig defaults in backend/analytics/models.py. null = automatic. */
export const DETECTION_DEFAULTS = { minAreaPx: null, maxAreaPx: null, backgroundSamples: 31 } as const;

// Module scope: survives route changes.
let cache: AnalyticsSettings = {
  scaleMode: "pixels",
  umPerPx: 1,
  knownLengthUm: 100,
  metric: "length",
  filter: "all",
  view: "graph",
  setupTab: "scale",
};

export function useAnalyticsSettings() {
  const [settings, set] = useState(cache);
  const update = (patch: Partial<AnalyticsSettings>) => {
    cache = { ...cache, ...patch };
    set(cache);
  };
  return [settings, update] as const;
}

export type Update = ReturnType<typeof useAnalyticsSettings>[1];
