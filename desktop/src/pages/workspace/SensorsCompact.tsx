/* Sensor view: logging, chart navigation, chart and sensor picker. Names mirror the previous app. */
import { useState } from "react";
import { Icon } from "../../app/Icons";
import { useInstrument } from "../../app/instrument";
import { Button, ChartFrame, Select } from "../../ui";
import { cx } from "../../ui/cx";
import { MEASUREMENTS, SAMPLE_RATES, useSensorSettings } from "../sensors/model";
import { useSensorHistory } from "../sensors/useSensorData";
import { PanelBody } from "./common";
import { view } from "./store";

export function SensorsCompact() {
  const { board, data, run } = useInstrument();
  const [settings, update] = useSensorSettings();
  const [selected, setSelected] = useState(view.sensor);
  const [paused, setPaused] = useState(false);
  const [fit, setFit] = useState(false);
  const sensor = MEASUREMENTS.find((s) => s.id === selected);
  const span = fit ? 600 : Number(settings.window);
  const seriesFor = useSensorHistory([selected], paused);
  const logging = data?.logging ?? null;
  const path = settings.logPath || data?.defaultLogPath || "";

  return (
    <PanelBody notConnected={!board}>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Select label="Sample rate" hideLabel className="w-24" value={settings.sampleRate} options={SAMPLE_RATES} disabled={logging !== null} onChange={(sampleRate) => update({ sampleRate })} />
        <Button icon={<Icon name="record" />} disabled={!board || logging !== null || !path} onClick={() => void run("/api/sensors/logging/start", { path, interval: Number(settings.sampleRate) })}>Start logging</Button>
        <Button icon={<Icon name="stop" />} disabled={!logging} onClick={() => void run("/api/sensors/logging/stop")}>Stop</Button>
      </div>
      <div aria-label="Chart view" role="group" className="-mb-2 flex min-w-0 justify-end gap-1">
        <Button size="sm" variant="ghost" icon={<Icon name={paused ? "play" : "pause"} />} aria-pressed={paused} disabled={!board} onClick={() => setPaused((p) => !p)}>{paused ? "Resume" : "Pause"}</Button>
        <Button size="sm" variant="ghost" aria-pressed={fit} disabled={!board} onClick={() => setFit(true)}>Fit</Button>
        <Button size="sm" variant="ghost" disabled={!board || (!paused && !fit)} onClick={() => { setPaused(false); setFit(false); }}>Live</Button>
      </div>
      <ChartFrame
        label={`${sensor?.label ?? "Sensor"} over time`}
        xLabel="Time (s, 0 = now)"
        yLabel={sensor ? `${sensor.label} (${sensor.unit})` : "Value"}
        xDomain={board ? [-span, 0] : undefined}
        series={seriesFor(selected, span)}
        emptyTitle="No samples"
        minHeight={140}
        fill
      />
      <div role="radiogroup" aria-label="Sensor to display" className="corner grid shrink-0 grid-cols-2 gap-0.5 rounded-control bg-(--bg-sunken) p-0.5 @min-[340px]:grid-cols-3">
        {MEASUREMENTS.slice(0, 6).map((s) => (
          <label
            key={s.id}
            className={cx(
              "corner flex h-8 min-w-0 cursor-pointer items-center justify-center rounded-tile px-2 text-small transition-colors duration-100 has-focus-visible:outline-2 has-focus-visible:outline-(--accent)",
              s.id === selected ? "bg-(--bg-raised) font-semibold shadow-[0_1px_2px_rgb(20_20_24/0.08),0_0_0_1px_var(--border-default)]" : "font-medium text-(--text-muted) hover:text-(--text-default)",
            )}
          >
            <input type="radio" name="workspace-sensor" className="sr-only" checked={s.id === selected} onChange={() => { view.sensor = s.id; setSelected(s.id); }} />
            <span className="truncate">{s.label}</span>
          </label>
        ))}
      </div>
    </PanelBody>
  );
}
