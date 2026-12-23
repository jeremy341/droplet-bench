import { useMemo, useState } from "react";
import { EmptyState, Panel, Segmented, Stat, StepChart, Table } from "../../ui";
import type { Compatibility, Generated } from "./engine";

// Drawing limits only; the figures above the table always cover the whole sequence.
const MAX_PLOTTED = 2000;
const MAX_ROWS = 200;

const duration = (ms: number) => (ms >= 1000 ? { value: (ms / 1000).toFixed(1), unit: "s" } : { value: String(ms), unit: "ms" });

export function Preview({ result, check, context }: { result: Generated | null; check: Compatibility; context: string }) {
  const [view, setView] = useState<"graph" | "steps">("graph");
  const plot = useMemo(() => {
    if (!result) return null;
    let elapsed = 0;
    const points: [number, number][] = [];
    let low = Infinity;
    let high = -Infinity;
    for (const step of result.steps.slice(0, MAX_PLOTTED)) {
      points.push([elapsed / 1000, step.vpp]);
      elapsed += step.ms;
      low = Math.min(low, step.vpp);
      high = Math.max(high, step.vpp);
    }
    points.push([elapsed / 1000, points[points.length - 1][1]]);
    // Round axis: a tens floor and four equal divisions.
    const pad = Math.max(5, (high - low) * 0.08);
    const floor = Math.max(0, Math.floor((low - pad) / 10) * 10);
    const top = floor + Math.ceil((high + pad - floor) / 20) * 20;
    return { points, x: [0, elapsed / 1000] as [number, number], y: [floor, top] as [number, number] };
  }, [result]);

  const series = useMemo(() => (plot ? [{ label: "Command", points: plot.points }] : []), [plot]);
  const rows = useMemo(() => result?.steps.slice(0, MAX_ROWS).map((s, i) => ({ n: i + 1, ...s })) ?? [], [result]);
  const cut = result !== null && result.steps.length > MAX_PLOTTED;
  const cycle = result ? duration(result.cycleMs) : null;
  const total = result ? duration(result.totalMs) : null;

  return (
    <Panel
      title="Commanded preview"
      actions={
        <span className="flex min-w-0 items-center gap-3">
          <span className="max-w-56 truncate text-caption font-semibold text-(--text-muted)">{context}</span>
          <Segmented label="Preview view" value={view} options={[{ value: "graph", label: "Graph" }, { value: "steps", label: "Steps" }]} onChange={setView} />
        </span>
      }
      flush
      fill
    >
      {/* Why it can or cannot run. A reason it cannot moves to the middle of the empty chart. */}
      <p role="status" className={check.ok ? "m-0 px-5 text-caption text-(--text-muted)" : "sr-only"}>{check.reason}</p>
      <div className="flex flex-wrap gap-x-10 gap-y-2 px-5 py-3">
        <Stat label="Per cycle" value={result?.stepsPerCycle ?? null} unit={result ? "steps" : undefined} />
        <Stat label="Total" value={result?.steps.length ?? null} unit={result ? "steps" : undefined} />
        <Stat label="Cycle" value={cycle?.value ?? null} unit={cycle?.unit} />
        <Stat label="Duration" value={total?.value ?? null} unit={total?.unit} />
        <Stat label="Wave freq." value={result ? result.waveHz.toFixed(2) : null} unit={result ? "Hz" : undefined} />
      </div>
      {view === "graph" ? (
        <div className="flex min-h-0 flex-1 flex-col px-5 pb-4">
          <StepChart
            label="Commanded amplitude over time"
            xLabel={cut ? `Time (s), first ${MAX_PLOTTED} steps` : "Time (s)"}
            yLabel="Amplitude (Vpp)"
            xDomain={plot?.x}
            yDomain={plot?.y}
            series={series}
            emptyTitle="No preview"
            emptyDetail={check.ok ? undefined : check.reason}
            minHeight={160}
            fill
          />
        </div>
      ) : (
        <div role="region" aria-label="Generated steps list" className="flex min-h-0 min-w-0 flex-1 flex-col [&>div]:min-h-0 [&>div]:flex-1">
          {rows.length === 0 ? (
            <EmptyState title="No steps" compact />
          ) : (
            <Table
              label="Generated steps"
              dense
              rows={rows}
              rowKey={(r) => String(r.n)}
              columns={[
                { key: "n", header: "Step", mono: true, cell: (r) => r.n },
                { key: "vpp", header: "Amplitude (Vpp)", mono: true, align: "right", cell: (r) => r.vpp },
                { key: "ms", header: "Duration (ms)", mono: true, align: "right", cell: (r) => r.ms },
              ]}
              empty={null}
            />
          )}
          {result && result.steps.length > MAX_ROWS && (
            <p className="m-0 px-5 py-1.5 text-caption text-(--text-faint)">First {MAX_ROWS} of {result.steps.length} steps listed.</p>
          )}
        </div>
      )}
    </Panel>
  );
}
