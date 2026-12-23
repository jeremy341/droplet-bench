// Route ids double as URL hashes (#pumps) and as file names in src/pages.
export type RouteId = "home" | "pumps" | "wave" | "valves" | "sensors" | "camera" | "analytics" | "workspace";

export interface RouteDef {
  id: RouteId;
  label: string;
  group: "Experiment" | "Observe" | "Tools";
  /** False until the page talks to hardware or real data. Drives the navigation marker. */
  wired: boolean;
  /** Shift+<key> jumps to the page (same numbers as the retired PyQt app). */
  key: string;
}

export const ROUTES: RouteDef[] = [
  { id: "home", label: "Home", group: "Experiment", wired: true, key: "1" },
  { id: "pumps", label: "Pumps", group: "Experiment", wired: true, key: "2" },
  { id: "wave", label: "Wave", group: "Experiment", wired: true, key: "4" },
  { id: "valves", label: "Valves", group: "Experiment", wired: false, key: "7" },
  { id: "sensors", label: "Sensors", group: "Observe", wired: true, key: "3" },
  { id: "camera", label: "Camera", group: "Observe", wired: true, key: "5" },
  { id: "analytics", label: "Analytics", group: "Observe", wired: true, key: "6" },
  { id: "workspace", label: "Workspace", group: "Tools", wired: true, key: "8" },
];
