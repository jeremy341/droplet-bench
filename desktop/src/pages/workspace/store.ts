/*
 * Workspace layout state. It only says which panels are shown and where; it never touches hardware.
 * Presets and rules mirror backend/workspace (presets.py, controller.py, registry.py).
 * Kept at module scope so the layout survives page changes.
 */
import { useSyncExternalStore } from "react";
import type { IconName } from "../../app/Icons";
import type { DockSide, DockZone } from "../../ui/WorkspaceDock";

export type PanelId = "pumps" | "sensors" | "wave" | "camera";
export type Preset = "custom" | "control" | "wave_test" | "observation";

export const PANELS: Record<PanelId, { label: string; title: string; icon: IconName }> = {
  pumps: { label: "Pumps", title: "Pump control", icon: "pumps" },
  sensors: { label: "Sensors", title: "Live sensor data", icon: "sensors" },
  wave: { label: "Wave", title: "Wave control", icon: "wave" },
  camera: { label: "Camera", title: "Camera", icon: "camera" },
};

export const PRESETS: Record<Preset, { label: string; title: string }> = {
  custom: { label: "Custom", title: "Workspace" },
  control: { label: "Control", title: "Control workspace" },
  wave_test: { label: "Wave test", title: "Wave test workspace" },
  observation: { label: "Observation", title: "Observation workspace" },
};

type Slots = Record<DockSide, PanelId | null>;

const PRESET_SLOTS: Record<Exclude<Preset, "custom">, Slots> = {
  control: { left: "pumps", right: "sensors" },
  wave_test: { left: "wave", right: "sensors" },
  observation: { left: "camera", right: "sensors" },
};

export interface Layout {
  preset: Preset;
  slots: Slots;
  /** Left share of the width. */
  ratio: number;
  floating: DockSide | null;
}

let custom: Slots = { left: null, right: null };
let layout: Layout = { preset: "control", slots: PRESET_SLOTS.control, ratio: 0.5, floating: null };
const listeners = new Set<() => void>();

function set(next: Layout) {
  layout = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useLayout = () => useSyncExternalStore(subscribe, () => layout);

const other = (side: DockSide): DockSide => (side === "left" ? "right" : "left");

export function applyPreset(preset: Preset) {
  set({ preset, slots: preset === "custom" ? custom : PRESET_SLOTS[preset], ratio: 0.5, floating: null });
}

/** Choosing or closing a panel makes the layout Custom, as in the previous app. */
export function setPanel(side: DockSide, panel: PanelId | null) {
  if (panel && layout.slots[other(side)] === panel) return;
  custom = { ...layout.slots, [side]: panel };
  set({ preset: "custom", slots: custom, ratio: layout.ratio, floating: layout.floating === side && !panel ? null : layout.floating });
}

function swapWith(floating: DockSide | null) {
  custom = { left: layout.slots.right, right: layout.slots.left };
  set({ preset: "custom", slots: custom, ratio: 1 - layout.ratio, floating });
}

/** A floating panel stays floating when the sides are swapped. */
export const swapPanels = () => swapWith(layout.floating && other(layout.floating));

export function clearPanels() {
  custom = { left: null, right: null };
  set({ preset: "custom", slots: custom, ratio: 0.5, floating: null });
}

export function movePanel(side: DockSide, zone: DockZone) {
  if (zone === "float") set({ ...layout, floating: side });
  else if (zone === side) set({ ...layout, floating: null });
  else swapWith(null);
}

export const setRatio = (ratio: number) => set({ ...layout, ratio });

/* View choices inside the compact panels. They send nothing to the board. */
export const view = {
  pumpChannels: ["1", "2"] as [string, string],
  sensor: "liquid_flow",
};
