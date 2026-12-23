/* Compact waveform editor. It edits the same drafts as the Wave page. */
import { useEffect, useMemo } from "react";
import { api } from "../../app/api";
import { Icon } from "../../app/Icons";
import { useInstrument } from "../../app/instrument";
import { Button, NumberField, Reason, Select, Stat, StatRow, StepChart } from "../../ui";
import { compatibility, generate, TEMPLATES } from "../wave/engine";
import { mergeLibrary, useWave, type Draft } from "../wave/store";
import { useWaveTest } from "../wave/useWaveTest";
import { PanelBody } from "./common";

const CHANNELS = [1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: `CH${n}` }));
const FIELDS = [
  ["minVpp", "Min amplitude", "Vpp"],
  ["maxVpp", "Max amplitude", "Vpp"],
  ["incrementVpp", "Increment", "Vpp"],
  ["stepMs", "Step duration", "ms"],
  ["cycles", "Cycles", ""],
  ["frequencyHz", "Driver frequency", "Hz"],
] as const;

export function WaveCompact() {
  const { adapter } = useInstrument();
  const [wave, setWave] = useWave();
  const draft = wave.drafts.find((d) => d.id === wave.selected)!;
  const { channel } = wave;
  const check = useMemo(() => compatibility(draft, channel), [draft, channel]);
  const result = useMemo(() => (check.ok ? generate(draft, channel) : null), [check.ok, draft, channel]);
  const test = useWaveTest(draft, channel);

  useEffect(() => {
    if (adapter.state !== "online") return;
    api.waveforms().then((r) => mergeLibrary(r.waveforms)).catch(() => {});
  }, [adapter.state]);

  const change = (patch: Partial<Draft>) => setWave((w) => ({ ...w, drafts: w.drafts.map((d) => (d.id === w.selected ? { ...d, dirty: true, ...patch } : d)) }));
  const series = useMemo(() => {
    if (!result) return [];
    let elapsed = 0;
    const points: [number, number][] = result.steps.slice(0, 2000).map((s) => {
      const at = elapsed / 1000;
      elapsed += s.ms;
      return [at, s.vpp];
    });
    if (points.length) points.push([elapsed / 1000, points[points.length - 1][1]]);
    return [{ label: "Command", points }];
  }, [result]);

  return (
    <PanelBody>
      <div className="grid min-w-0 grid-cols-2 gap-2 @min-[320px]:grid-cols-3">
        <Select label="Waveform" value={String(draft.id)} options={wave.drafts.map((d) => ({ value: String(d.id), label: d.name.trim() || "(unnamed)" }))} onChange={(id) => setWave((w) => ({ ...w, selected: Number(id) }))} />
        <Select label="Target channel" value={String(channel)} options={CHANNELS} onChange={(v) => setWave((w) => ({ ...w, channel: Number(v) }))} />
        <Select label="Create from" value={draft.template} options={TEMPLATES.map((t) => ({ value: t, label: t }))} onChange={(template) => change({ template })} />
        {FIELDS.map(([key, label, unit]) => (
          <NumberField key={key} label={label} unit={unit || undefined} value={draft[key]} onChange={(v) => change({ [key]: Math.round(v) })} />
        ))}
      </div>
      <StepChart label="Waveform preview" xLabel="Time (s)" yLabel="Amplitude (Vpp)" series={series} emptyTitle="No preview" emptyDetail={check.ok ? undefined : check.reason} minHeight={130} fill />
      <StatRow>
        <Stat label="Total steps" value={result?.steps.length ?? null} />
        <Stat label="Cycle" value={result ? (result.cycleMs / 1000).toFixed(1) : null} unit={result ? "s" : undefined} />
        <Stat label="Wave freq." value={result ? result.waveHz.toFixed(2) : null} unit={result ? "Hz" : undefined} />
      </StatRow>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="primary" icon={<Icon name="play" />} disabled={!check.ok || test.lock !== null} onClick={test.start}>Test waveform</Button>
        <Button icon={<Icon name="stop" />} disabled={!test.running} onClick={test.stop}>Stop</Button>
      </div>
      <div className="flex justify-center">
        <Reason>{test.status}</Reason>
      </div>
    </PanelBody>
  );
}
