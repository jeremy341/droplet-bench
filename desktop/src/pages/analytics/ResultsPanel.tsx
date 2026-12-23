import type { Measurement } from "../../app/api";
import { ChartFrame, EmptyState, Panel, Segmented, Select, Table, type Column } from "../../ui";
import type { AnalyticsSettings, DropletFilter, Metric, Update } from "./model";
import { Summary } from "./Summary";
import type { Analytics } from "./useAnalytics";

const METRICS: { value: Metric; label: string }[] = [
  { value: "length", label: "Length" },
  { value: "velocity", label: "Velocity" },
  { value: "spacing", label: "Spacing" },
];
const FILTERS: { value: DropletFilter; label: string }[] = [
  { value: "all", label: "All droplets" },
  { value: "valid", label: "Valid only" },
  { value: "rejected", label: "Rejected only" },
];
/** Three graphs and the table share one switch, so the controls stay on one line. */
const VIEWS: { value: Metric | "table"; label: string }[] = [...METRICS, { value: "table", label: "Table" }];
const MAX_ROWS = 500;

const num = (v: number | null, digits: number) => (v === null ? "" : v.toFixed(digits));

/** Column set of the exported CSV (backend/analytics/csv_export.py), in the calibrated unit. */
function columns(calibrated: boolean): Column<Measurement>[] {
  const length = calibrated ? "µm" : "px";
  const defs: [string, (m: Measurement) => string | number][] = [
    ["ID", (m) => m.droplet_id],
    ["Time (s)", (m) => num(m.timestamp_s, 3)],
    ["Frame", (m) => m.frame_index],
    [`Length (${length})`, (m) => num(calibrated ? m.length_um : m.length_px, 1)],
    [`Width (${length})`, (m) => num(calibrated ? m.width_um : m.width_px, 1)],
    ["Area (px²)", (m) => num(m.area_px2, 1)],
    ["Aspect", (m) => num(m.aspect_ratio, 2)],
    [`Velocity (${calibrated ? "mm/s" : "px/s"})`, (m) => num(calibrated ? m.velocity_mm_s : m.velocity_px_s, calibrated ? 3 : 1)],
    [`Spacing (${length})`, (m) => num(calibrated ? m.spacing_um : m.spacing_px, 1)],
    ["Confidence (%)", (m) => num(m.confidence_score, 0)],
    ["Observations", (m) => m.observation_count],
    ["Geometry var.", (m) => num(m.geometry_variation, 3)],
    ["Method", (m) => m.method],
    ["Status", (m) => (m.valid ? "Valid" : "Rejected")],
    ["Rejection reason", (m) => m.rejection_reason],
  ];
  return defs.map(([header, cell]) => ({ key: header, header, cell }));
}

export function ResultsPanel({ settings, update, analytics }: { settings: AnalyticsSettings; update: Update; analytics: Analytics }) {
  const calibrated = !!analytics.state?.config?.umPerPx;
  const metric = METRICS.find((m) => m.value === settings.metric)!.label;
  const unit = settings.metric === "velocity" ? (calibrated ? "mm/s" : "px/s") : calibrated ? "µm" : "px";
  const graph = settings.view === "graph";
  const rows = analytics.results.measurements.filter((m) => settings.filter === "all" || m.valid === (settings.filter === "valid"));
  const value = (m: Measurement) =>
    settings.metric === "length" ? (calibrated ? m.length_um : m.length_px)
      : settings.metric === "velocity" ? (calibrated ? m.velocity_mm_s : m.velocity_px_s)
        : calibrated ? m.spacing_um : m.spacing_px;
  const points = rows.flatMap((m): [number, number][] => {
    const v = value(m);
    return v === null ? [] : [[m.timestamp_s, v]];
  });
  const status = analytics.state?.error || (analytics.state?.running ? "Analyzing…" : analytics.state?.complete === false ? "Stopped early: partial results" : "");

  return (
    <Panel fill flush className="@min-[760px]:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 pt-4 pb-2">
        <h2 className="sr-only">Results</h2>
        <Summary summary={analytics.results.summary} calibrated={calibrated} />
        <div className="flex items-center gap-2">
          {status && <span role="status" className="text-caption text-(--text-muted)">{status}</span>}
          <Segmented
            label="Result view"
            value={graph ? settings.metric : "table"}
            options={VIEWS}
            onChange={(v) => update(v === "table" ? { view: "table" } : { view: "graph", metric: v })}
          />
          <Select label="Droplet filter" hideLabel className="w-32" value={settings.filter} options={FILTERS} onChange={(filter) => update({ filter })} />
        </div>
      </div>
      {graph ? (
        <div className="flex min-h-0 flex-1 flex-col px-4 pb-2">
          {/* One point per droplet (`dots`), never a line: rejected or lost droplets leave real gaps. */}
          <ChartFrame
            label={`Droplet ${metric.toLowerCase()} over time`}
            xLabel="Time (s)"
            yLabel={`${metric} (${unit})`}
            series={[{ label: metric, points, dots: true }]}
            emptyTitle="No analysis results"
            emptyDetail="Load a recording and press Analyze."
            minHeight={90}
            fill
          />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-auto [&_th]:whitespace-nowrap">
          <Table label="Per-droplet results" rows={rows.slice(0, MAX_ROWS)} rowKey={(m) => String(m.droplet_id)} columns={columns(calibrated)} empty={null} />
          {rows.length === 0 && <EmptyState title="No droplets yet" compact>One row per tracked droplet after analysis.</EmptyState>}
          {rows.length > MAX_ROWS && <p className="m-0 px-5 py-1.5 text-caption text-(--text-faint)">First {MAX_ROWS} of {rows.length} droplets shown. The CSV has all of them.</p>}
        </div>
      )}
    </Panel>
  );
}
