import { Button, Field, NumberField, Panel, Reason, Select, TextField } from "../../ui";
import { Icon } from "../../app/Icons";
import { driverFor } from "../pumps/drivers";
import { MAX_STEP_MS, MIN_STEP_MS, TEMPLATES, samplesPerCycle } from "./engine";
import type { Draft } from "./store";
import type { WaveTest } from "./useWaveTest";

const CHANNELS = [1, 2, 3, 4, 5, 6].map((c) => ({ value: String(c), label: `CH${c}` }));

export function Editor({ draft, channel, nameError, onChange, onChannel, test, runnable }: {
  draft: Draft;
  channel: number;
  nameError?: string;
  onChange: (patch: Partial<Draft>) => void;
  onChannel: (channel: number) => void;
  test: WaveTest;
  /** The definition can run on the chosen channel. */
  runnable: boolean;
}) {
  const driver = driverFor(channel);
  const whole = (key: "minVpp" | "maxVpp" | "incrementVpp" | "stepMs" | "cycles" | "frequencyHz") => (v: number) => onChange({ [key]: Math.round(v) });
  return (
    <Panel
      title="Editor"
      fill
      footer={
        <div className="flex flex-col gap-2 py-1">
          <div className="grid grid-cols-[3fr_2fr] gap-2">
            <Button variant="primary" icon={<Icon name="play" />} disabled={!runnable || test.lock !== null} onClick={test.start}>Test waveform</Button>
            <Button icon={<Icon name="stop" />} disabled={!test.running} onClick={test.stop}>Stop</Button>
          </div>
          <div className="flex justify-center">
            <Reason id="wave-test-lock">{test.status}</Reason>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 [@media(min-height:760px)]:gap-y-2.5">
        <TextField label="Waveform name" className="col-span-2" maxLength={50} value={draft.name} error={nameError} onChange={(e) => onChange({ name: e.target.value })} />
        <Select label="Create from" value={draft.template} options={TEMPLATES.map((t) => ({ value: t, label: t }))} onChange={(template) => onChange({ template })} />
        <Select label="Test on" value={String(channel)} options={CHANNELS} onChange={(v) => onChannel(Number(v))} />
        <NumberField label="Min amplitude" unit="Vpp" min={0} max={250} value={draft.minVpp} onChange={whole("minVpp")} />
        <NumberField label="Max amplitude" unit="Vpp" min={0} max={250} value={draft.maxVpp} onChange={whole("maxVpp")} />
        {draft.template === "Sine" || draft.template === "Square" ? (
          <Field label={draft.template === "Sine" ? "Samples per cycle" : "Increment"}>
            {(ids) => (
              <output {...ids} className="corner tabular flex h-9 items-center justify-end rounded-control px-3 text-small text-(--text-faint) shadow-[inset_0_0_0_1px_var(--border-default)]">
                {draft.template === "Sine" ? `${samplesPerCycle(draft)} (from timing)` : "Not required"}
              </output>
            )}
          </Field>
        ) : (
          <NumberField label="Increment" unit="Vpp" min={1} max={250} value={draft.incrementVpp} onChange={whole("incrementVpp")} />
        )}
        <NumberField label="Step duration" unit="ms" min={MIN_STEP_MS} max={MAX_STEP_MS} step={10} value={draft.stepMs} onChange={whole("stepMs")} />
        <NumberField label="Cycle duration" unit="s" min={0.1} max={600} step={0.1} value={draft.cycleMs / 1000} onChange={(v) => onChange({ cycleMs: Math.round(v * 10) * 100 })} />
        <NumberField label="Cycles" min={1} max={1000} value={draft.cycles} onChange={whole("cycles")} />
        <NumberField
          label="Driver frequency"
          unit="Hz"
          min={8}
          max={800}
          value={draft.frequencyHz}
          onChange={whole("frequencyHz")}
          hint={`F${driver.index}: ${driver.frequency[0]}–${driver.frequency[1]} Hz`}
        />
      </div>
    </Panel>
  );
}
