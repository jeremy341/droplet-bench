/*
 * Waveform drafts and the saved library. A draft with a `libraryId` is stored by the adapter in
 * data/waveforms.json; the others live until the app closes.
 */
import { useEffect, useState } from "react";
import type { WaveDefinitionJson } from "../../app/api";
import type { Definition, Template } from "./engine";

export interface Draft extends Definition {
  id: number;
  libraryId?: string;
  /** Edited since it was last saved. */
  dirty?: boolean;
}

interface WaveStore {
  drafts: Draft[];
  selected: number;
  channel: number;
}

let nextId = 1;

/** WaveformDefinition defaults from the engine; the name is the legacy library's. */
export function newDraft(existing: Draft[], from?: Draft): Draft {
  const base = from ? `${from.name.trim()} Copy` : "Untitled Waveform";
  const taken = new Set(existing.map((d) => d.name.trim().toLowerCase()));
  let name = base;
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base} ${n}`;
  return {
    template: "Triangle",
    minVpp: 80,
    maxVpp: 180,
    incrementVpp: 10,
    stepMs: 100,
    cycleMs: 2000,
    cycles: 5,
    frequencyHz: 100,
    ...from,
    name,
    id: nextId++,
    libraryId: undefined,
    dirty: undefined,
  };
}

const first = newDraft([]);

// CH2 is the legacy default test channel.
let cache: WaveStore = { drafts: [first], selected: first.id, channel: 2 };
const listeners = new Set<(next: WaveStore) => void>();
let wantedLibraryId: string | null = null;

function update(change: (previous: WaveStore) => WaveStore) {
  cache = change(cache);
  listeners.forEach((listener) => listener(cache));
}

export function useWave() {
  const [value, set] = useState(cache);
  useEffect(() => {
    listeners.add(set);
    set(cache);
    return () => void listeners.delete(set);
  }, []);
  return [value, update] as const;
}

/** Put the adapter's saved waveforms into the draft list. Unsaved edits are left alone. */
export function mergeLibrary(items: (WaveDefinitionJson & { id: string })[]) {
  update((w) => {
    const known = new Set(w.drafts.map((d) => d.libraryId));
    const added = items
      .filter((item) => !known.has(item.id))
      .map(({ id, template, ...rest }) => ({ ...rest, template: template as Template, id: nextId++, libraryId: id }));
    const drafts = [...w.drafts.map((d) => {
      const item = d.dirty ? undefined : items.find((i) => i.id === d.libraryId);
      return item ? { ...d, ...item, template: item.template as Template, id: d.id, libraryId: item.id } : d;
    }), ...added];
    const wanted = drafts.find((d) => d.libraryId === wantedLibraryId);
    if (wanted) wantedLibraryId = null;
    return { ...w, drafts, selected: wanted?.id ?? w.selected };
  });
}

export const sessionWaveState = () => ({
  editor_waveform_id: cache.drafts.find((d) => d.id === cache.selected)?.libraryId ?? null,
  test_channel: cache.channel,
});

export function selectFromSession(state: { editor_waveform_id?: string | null; test_channel?: number }) {
  update((w) => {
    const draft = w.drafts.find((d) => d.libraryId && d.libraryId === state.editor_waveform_id);
    // Not loaded yet: select it when the library arrives.
    wantedLibraryId = draft ? null : (state.editor_waveform_id ?? null);
    const channel = [1, 2, 3, 4, 5, 6].includes(state.test_channel ?? 0) ? state.test_channel! : w.channel;
    return { ...w, channel, selected: draft?.id ?? w.selected };
  });
}
