import { ChannelRow, Panel, Segmented } from "../../ui";
import { CARRIER_SHAPES } from "./drivers";
import type { DriverControls } from "./useOutputs";

// One column grid for every line of a driver, so sliders, number boxes and switches line up.
const COLS = "grid grid-cols-[4.25rem_minmax(0,1fr)_5.5rem_4.5rem] items-center gap-x-3 px-3";
/* The same tracks on the kit's ChannelRow. A frequency row has no switch and leaves the last track empty. */
const ROWS = "[&>div]:min-h-17 [&>div]:grid-cols-[4.25rem_minmax(0,1fr)_5.5rem_4.5rem] [&>div]:gap-x-3";

const range = ([min, max]: [number, number], unit: string) => `${min}–${max} ${unit}`;

export function DriverCard({ controls }: { controls: DriverControls }) {
  const { driver } = controls;
  const { channels } = driver;
  const span = channels.length > 1 ? `CH${channels[0]}–CH${channels[channels.length - 1]}` : `CH${channels[0]}`;
  const unconfirmed = channels.some((c) => controls.channels[c]?.on && controls.channels[c]?.hardwareState === "unknown");
  return (
    <Panel
      title={driver.name}
      actions={<span className="tabular text-caption text-(--text-faint)">{`F${driver.index} · ${span}`}</span>}
      flush
    >
      <div className="flex flex-col px-2 pb-2">
        <div className={`relative mb-1 ${ROWS}`}>
          <ChannelRow
            label="Frequency"
            name={`${driver.name} frequency`}
            value={controls.frequency}
            min={driver.frequency[0]}
            max={driver.frequency[1]}
            unit="Hz"
            onChange={controls.previewFrequency}
            onCommit={controls.commitFrequency}
          />
          <span className="tabular pointer-events-none absolute top-[44px] left-3 text-caption whitespace-nowrap text-(--text-faint)">
            {range(driver.frequency, "Hz")}
          </span>
        </div>

        {driver.carrier && (
          <div className="grid min-h-11 grid-cols-[4.25rem_minmax(0,1fr)] items-center gap-x-3 px-3">
            <span aria-hidden="true" className="text-small whitespace-nowrap text-(--text-muted)">Wave shape</span>
            <div
              title={controls.busy ? "Stop every channel of this driver to change the wave shape" : undefined}
              className="min-w-0 [&_button]:flex-1 [&_button]:px-1.5 @min-[440px]:[&_button]:px-3 [&>div]:flex [&>div]:w-full"
            >
              <Segmented
                label={`${driver.name} wave shape`}
                value={controls.shape}
                options={CARRIER_SHAPES.map((s) => ({ value: s, label: s }))}
                onChange={controls.setShape}
                disabled={controls.busy}
              />
            </div>
          </div>
        )}

        <div aria-hidden="true" className={`${COLS} mt-1 h-8 border-t border-(--border-default) pt-1 text-caption text-(--text-faint)`}>
          <span>Channel</span>
          <span className="tabular col-span-2 whitespace-nowrap">Amplitude · {range(driver.amplitude, "Vpp")}</span>
          <span className="justify-self-end">Output</span>
        </div>

        <div className={`flex flex-col ${ROWS}`}>
          {channels.map((channel) => {
            const state = controls.channels[channel];
            const wave = state?.owner === "waveform";
            const unsure = state?.on && state.hardwareState === "unknown";
            return (
              <ChannelRow
                key={channel}
                label={wave ? `CH${channel} wave` : unsure ? `CH${channel} ?` : `CH${channel}`}
                name={`CH${channel} amplitude, ${range(driver.amplitude, "Vpp")}`}
                value={controls.amplitude[channel]}
                min={driver.amplitude[0]}
                max={driver.amplitude[1]}
                unit="Vpp"
                on={state ? state.on : null}
                onToggle={(on) => controls.toggle(channel, on)}
                toggleDisabled={!state || wave}
                disabled={wave}
                onChange={(v) => controls.previewAmplitude(channel, v)}
                onCommit={(v) => controls.commitAmplitude(channel, v)}
              />
            );
          })}
        </div>
        {unconfirmed && (
          <p className="m-0 px-3 pt-1 text-caption text-(--status-fault)">? The board did not confirm. Treat the output as on and switch it off again.</p>
        )}
      </div>
    </Panel>
  );
}
