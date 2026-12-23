/* Two pump channels, like the previous compact panel. Same controls and limits as the Pumps page. */
import { useState } from "react";
import { useInstrument } from "../../app/instrument";
import { ChannelRow, Select, Toggle } from "../../ui";
import { CARRIER_SHAPES } from "../pumps/drivers";
import { useOutputs } from "../pumps/useOutputs";
import { PanelBody } from "./common";
import { view } from "./store";

const SHAPES = CARRIER_SHAPES.map((s) => ({ value: s, label: s }));

export function PumpsCompact() {
  const { board } = useInstrument();
  const outputs = useOutputs();
  const [channels, setChannels] = useState(view.pumpChannels);
  const pick = (slot: number, channel: string) => {
    const next: [string, string] = [...channels];
    next[slot] = channel;
    view.pumpChannels = next;
    setChannels(next);
  };
  return (
    <PanelBody notConnected={!board}>
      <div className="flex flex-col gap-6">
        {channels.map((id, slot) => {
          const channel = Number(id);
          const controls = outputs.find((o) => o.driver.channels.includes(channel))!;
          const { driver } = controls;
          const state = controls.channels[channel];
          const wave = state?.owner === "waveform";
          const limits = `${driver.frequency[0]}–${driver.frequency[1]} Hz · ${driver.amplitude[0]}–${driver.amplitude[1]} Vpp`;
          return (
            <section key={slot} aria-label={`CH${id}`} className="flex flex-col gap-1">
              <div className="flex items-center gap-3">
                <Select
                  label={`Channel in row ${slot + 1}`}
                  hideLabel
                  className="w-24 shrink-0"
                  value={id}
                  options={["1", "2", "3", "4", "5", "6"].map((n) => ({ value: n, label: `CH${n}`, disabled: channels[1 - slot] === n }))}
                  onChange={(v) => pick(slot, v)}
                />
                <span className="flex min-w-0 flex-1 flex-col text-caption">
                  <span className="truncate font-semibold text-(--text-muted)">{wave ? "Waveform running" : driver.name}</span>
                  <span className="tabular truncate text-(--text-faint)" title={limits}>{limits}</span>
                </span>
                <Toggle label={`CH${id} output`} hideLabel checked={state ? state.on : null} onChange={(on) => controls.toggle(channel, on)} disabled={!state || wave} />
              </div>
              <div className="-mx-3 flex min-w-0 flex-col">
                <ChannelRow label="Frequency" name={`CH${id} frequency`} value={controls.frequency} min={driver.frequency[0]} max={driver.frequency[1]} unit="Hz" onChange={controls.previewFrequency} onCommit={controls.commitFrequency} />
                <ChannelRow label="Amplitude" name={`CH${id} amplitude`} value={controls.amplitude[channel]} min={driver.amplitude[0]} max={driver.amplitude[1]} unit="Vpp" disabled={wave} onChange={(v) => controls.previewAmplitude(channel, v)} onCommit={(v) => controls.commitAmplitude(channel, v)} />
              </div>
              {driver.carrier && (
                <div className="flex items-center justify-between gap-3">
                  <span aria-hidden="true" className="text-body font-medium">Signal mode</span>
                  <Select label={`CH${id} signal mode`} hideLabel className="w-40" value={controls.shape} options={SHAPES} onChange={controls.setShape} disabled={controls.busy} />
                </div>
              )}
            </section>
          );
        })}
      </div>
    </PanelBody>
  );
}
