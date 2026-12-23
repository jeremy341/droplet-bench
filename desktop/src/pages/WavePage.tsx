import { useEffect, useMemo, useState } from "react";
import { api } from "../app/api";
import { Icon } from "../app/Icons";
import { useInstrument } from "../app/instrument";
import { Button, Page, Select } from "../ui";
import { Editor } from "./wave/Editor";
import { compatibility, generate } from "./wave/engine";
import { Preview } from "./wave/Preview";
import { mergeLibrary, newDraft, useWave, type Draft } from "./wave/store";
import { useWaveTest } from "./wave/useWaveTest";

export function WavePage() {
  const [wave, setWave] = useWave();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const draft = wave.drafts.find((d) => d.id === wave.selected)!;
  const { channel } = wave;
  const { adapter, run } = useInstrument();
  const test = useWaveTest(draft, channel);

  useEffect(() => {
    if (adapter.state !== "online") return;
    api.waveforms().then((r) => mergeLibrary(r.waveforms)).catch(() => {});
  }, [adapter.state]);

  const check = useMemo(() => compatibility(draft, channel), [draft, channel]);
  const result = useMemo(() => (check.ok ? generate(draft, channel) : null), [check.ok, draft, channel]);

  const duplicated = wave.drafts.some((d) => d.id !== draft.id && d.name.trim().toLowerCase() === draft.name.trim().toLowerCase());

  const change = (patch: Partial<Draft>) => setWave((w) => ({ ...w, drafts: w.drafts.map((d) => (d.id === w.selected ? { ...d, dirty: true, ...patch } : d)) }));
  const add = (from?: Draft) =>
    setWave((w) => {
      const next = newDraft(w.drafts, from);
      return { ...w, drafts: [...w.drafts, next], selected: next.id };
    });
  const save = async () => {
    const { id, libraryId, dirty, ...definition } = draft;
    const reply = await run<{ waveform: { id: string } }>("/api/waveforms/save", { definition: { ...definition, id: libraryId } });
    if (!reply) return;
    // Mark the draft that was saved, even if another one is selected by now.
    setWave((w) => ({ ...w, drafts: w.drafts.map((d) => (d.id === id ? { ...d, libraryId: reply.waveform.id, dirty: false } : d)) }));
  };
  const remove = async () => {
    if (!confirmDelete) return setConfirmDelete(true);
    setConfirmDelete(false);
    if (draft.libraryId && !(await run("/api/waveforms/delete", { id: draft.libraryId }))) return;
    setWave((w) => {
      const rest = w.drafts.filter((d) => d.id !== draft.id);
      const drafts = rest.length ? rest : [newDraft([])];
      return { ...w, drafts, selected: drafts[0].id };
    });
  };

  return (
    <Page
      title="Wave"
      fill
      actions={
        <>
          <span className="mr-1 text-caption text-(--text-faint)">{draft.libraryId && !draft.dirty ? "Saved" : "Not saved"}</span>
          <Select
            label="Waveform draft"
            hideLabel
            className="w-52"
            value={String(draft.id)}
            options={wave.drafts.map((d) => ({ value: String(d.id), label: d.name.trim() || "(unnamed)" }))}
            onChange={(id) => { setConfirmDelete(false); setWave((w) => ({ ...w, selected: Number(id) })); }}
          />
          <Button icon={<Icon name="download" />} disabled={adapter.state !== "online" || !draft.name.trim() || duplicated || !check.ok} onClick={save}>Save</Button>
          <Button icon={<Icon name="plus" />} onClick={() => add()}>New</Button>
          <Button onClick={() => add(draft)}>Duplicate</Button>
          <Button
            variant={confirmDelete ? "danger" : "ghost"}
            icon={<Icon name="trash" />}
            disabled={wave.drafts.length === 1 && !draft.libraryId}
            onClick={remove}
            onBlur={() => setConfirmDelete(false)}
          >
            {confirmDelete ? "Confirm delete" : "Delete"}
          </Button>
        </>
      }
    >
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 @min-[720px]:grid-cols-[19rem_minmax(0,1fr)] @min-[720px]:grid-rows-[minmax(0,1fr)] @min-[1000px]:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="flex min-h-0 min-w-0 flex-col">
          <Editor
            draft={draft}
            channel={channel}
            nameError={duplicated ? "Another draft already has this name." : undefined}
            onChange={change}
            onChannel={(c) => setWave((w) => ({ ...w, channel: c }))}
            test={test}
            runnable={check.ok}
          />
        </div>
        <div className="flex min-h-[32rem] min-w-0 flex-col gap-4 @min-[720px]:min-h-0">
          <Preview result={result} check={check} context={`CH${channel} · ${draft.name.trim() || "Unnamed"}`} />
        </div>
      </div>
    </Page>
  );
}
