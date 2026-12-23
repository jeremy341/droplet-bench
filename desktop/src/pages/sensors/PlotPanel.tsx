import { useState } from "react";
import { Icon } from "../../app/Icons";
import { useInstrument } from "../../app/instrument";
import { Button, ChartFrame, EmptyState, NotConnectedState, Panel, Segmented } from "../../ui";
import { MEASUREMENTS, WINDOWS, type SensorSettings } from "./model";
import { useSensorHistory } from "./useSensorData";

const BUFFER_SECONDS = 600;

/** One chart per selected measurement (one y axis per unit), stacked on a shared time window. */
export function PlotPanel({ settings, update }: { settings: SensorSettings; update: (patch: Partial<SensorSettings>) => void }) {
  const { board } = useInstrument();
  const [paused, setPaused] = useState(false);
  const [fit, setFit] = useState(false);
  const shown = MEASUREMENTS.filter((m) => settings.selected.includes(m.id));
  const span = fit ? BUFFER_SECONDS : Number(settings.window);
  const seriesFor = useSensorHistory(settings.selected, paused);

  return (
    <Panel fill>
      <div className="flex items-center gap-2">
        {/* The page is already called Sensors, so the title gives way before the controls wrap. */}
        <h2 className="mr-auto text-section font-semibold whitespace-nowrap @max-[40rem]:sr-only">Live sensor data</h2>
        <div className="@max-[40rem]:mr-auto">
          <Segmented label="Time window" value={settings.window} options={WINDOWS} onChange={(window) => { setFit(false); update({ window }); }} />
        </div>
        <Button size="sm" icon={<Icon name={paused ? "play" : "pause"} />} aria-pressed={paused} title="Freeze the view while data keeps arriving" disabled={!board} onClick={() => setPaused((p) => !p)}>
          {paused ? "Resume" : "Pause"}
        </Button>
        <Button size="sm" aria-pressed={fit} title="Show everything buffered (up to 10 minutes)" disabled={!board} onClick={() => setFit(true)}>Fit data</Button>
        <Button size="sm" title="Follow the newest samples" disabled={!board || (!paused && !fit)} onClick={() => { setPaused(false); setFit(false); }}>Live view</Button>
      </div>

      {!board ? (
        <NotConnectedState>Plots start when a board sends data.</NotConnectedState>
      ) : shown.length === 0 ? (
        <EmptyState title="No measurement selected">Tick one or two in the list.</EmptyState>
      ) : (
        shown.map((m) => {
          const series = seriesFor(m.id, span);
          return (
            <ChartFrame
              key={m.id}
              label={`${m.label} over time`}
              xLabel="Time (s, 0 = now)"
              yLabel={`${m.label} (${m.unit})`}
              xDomain={[-span, 0]}
              series={series}
              emptyTitle="No samples yet"
              emptyDetail={board.sensors.status || "Waiting for the first reading."}
              minHeight={120}
              fill
            />
          );
        })
      )}
    </Panel>
  );
}
