/*
 * Charts (Bklit UI line chart, MIT, vendored in src/components/charts) and the image viewport.
 *
 * Honesty rule: ticks are drawn only for a known domain (given, or taken from real points). With no
 * points the chart is bare axes and a centred line of text; Bklit is not mounted, so it cannot draw
 * placeholder ticks or skeleton data.
 */
import { curveLinear, curveStepAfter } from "d3-shape";
import { scaleLinear } from "d3-scale";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useChart } from "@/components/charts/chart-context";
import { Grid } from "@/components/charts/grid";
import { Line } from "@/components/charts/line";
import { LineChart } from "@/components/charts/line-chart";
import { ChartTooltip } from "@/components/charts/tooltip/chart-tooltip";
import { YAxis } from "@/components/charts/y-axis";
import { cx } from "./cx";
import { EmptyState } from "./display";

export const CHART_COLORS = [1, 2, 3, 4, 5, 6].map((n) => `var(--chart-${n})`);

export interface Series {
  label: string;
  points: [x: number, y: number][];
  color?: string;
  /** Draw as a held step signal. */
  step?: boolean;
  /** Draw points only (per-droplet results). */
  dots?: boolean;
  /** A later piece of the previous series, after a dropout: same colour, no legend entry. */
  continuation?: boolean;
}

export interface ChartProps {
  /** Accessible name, e.g. "Flow rate over time". */
  label: string;
  xLabel: string;
  yLabel: string;
  /** Fixed x range. Without it the data extent is used. */
  xDomain?: [number, number];
  /** Fixed y range. Without it the range is rounded out from the visible data. */
  yDomain?: [number, number];
  /** Live view: show only the newest `window` x-units (seconds). Overrides `xDomain`. */
  window?: number;
  series?: Series[];
  emptyTitle: string;
  emptyDetail?: string;
  minHeight?: number;
  /** Take the free height of a flex column. */
  fill?: boolean;
}

const MARGIN = { top: 10, right: 16, bottom: 28, left: 48 };
const TICK_TEXT = { fill: "var(--chart-label)", fontSize: 11 };

const DOT = { radius: 3, strokeWidth: 0, ringGap: 0, inactiveBlur: 0, enterBlur: 0 };
const format = (n: number) => (Math.abs(n) >= 1000 ? n.toFixed(0) : String(Number(n.toFixed(2))));
const colorOf = (s: Series, i: number) => s.color ?? CHART_COLORS[i % CHART_COLORS.length];

function extent(series: Series[], axis: 0 | 1): [number, number] | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of series) {
    for (const p of s.points) {
      if (!Number.isFinite(p[axis])) continue;
      lo = Math.min(lo, p[axis]);
      hi = Math.max(hi, p[axis]);
    }
  }
  if (lo > hi) return null;
  return lo === hi ? [lo - 1, hi + 1] : [lo, hi];
}

/** Ticks inside a domain, both ends included when they are round numbers. */
const ticksOf = (domain: [number, number], count: number) => scaleLinear().domain(domain).ticks(count);

/** One row per distinct x. Step series hold their last value; other series leave a gap to be joined. */
function toRows(series: Series[]) {
  const xs = [...new Set(series.flatMap((s) => s.points.map((p) => p[0])))].sort((a, b) => a - b);
  const maps = series.map((s) => new Map(s.points));
  const held: (number | null)[] = series.map(() => null);
  return xs.map((x) => {
    const row: Record<string, unknown> = { date: new Date(x * 1000), x };
    series.forEach((s, i) => {
      const y = maps[i].get(x);
      if (y !== undefined) held[i] = y;
      row[`s${i}`] = y ?? (s.step ? held[i] : null);
    });
    return row;
  });
}

/** Numeric x axis (Bklit's own formats calendar dates). */
function XTicks({ domain }: { domain: [number, number] }) {
  const { xScale, innerHeight, innerWidth } = useChart();
  return (
    <g aria-hidden="true" className="tabular">
      <line x1={0} x2={innerWidth} y1={innerHeight} y2={innerHeight} stroke="var(--border-strong)" />
      {ticksOf(domain, Math.max(2, Math.floor(innerWidth / 90))).map((t) => {
        const x = xScale(new Date(t * 1000)) ?? 0;
        return (
          <text key={t} x={x} y={innerHeight + 18} textAnchor={x < 8 ? "start" : x > innerWidth - 8 ? "end" : "middle"} {...TICK_TEXT}>
            {format(t)}
          </text>
        );
      })}
    </g>
  );
}

function EmptyAxes({ width, height, xDomain, yDomain }: { width: number; height: number; xDomain?: [number, number]; yDomain?: [number, number] }) {
  const w = Math.max(0, width - MARGIN.left - MARGIN.right);
  const h = Math.max(0, height - MARGIN.top - MARGIN.bottom);
  return (
    <svg aria-hidden="true" width={width} height={height} className="tabular absolute inset-0">
      <g transform={`translate(${MARGIN.left},${MARGIN.top})`}>
        <path d={`M0 0V${h}H${w}`} fill="none" stroke="var(--border-strong)" />
        {yDomain && ticksOf(yDomain, 4).map((t) => (
          <text key={t} x={-8} y={h - ((t - yDomain[0]) / (yDomain[1] - yDomain[0])) * h + 4} textAnchor="end" {...TICK_TEXT}>{format(t)}</text>
        ))}
        {xDomain && ticksOf(xDomain, Math.max(2, Math.floor(w / 90))).map((t) => {
          const x = ((t - xDomain[0]) / (xDomain[1] - xDomain[0])) * w;
          return (
            <text key={t} x={x} y={h + 18} textAnchor={x < 8 ? "start" : x > w - 8 ? "end" : "middle"} {...TICK_TEXT}>{format(t)}</text>
          );
        })}
      </g>
    </svg>
  );
}

/**
 * Time-series chart with crosshair and tooltip. Several series share one y axis, so give series of
 * different units their own chart. For a live plot pass `window` (or a fixed `xDomain`).
 */
export function ChartFrame({ label, xLabel, yLabel, xDomain, yDomain, window: span, series = [], emptyTitle, emptyDetail, minHeight = 220, fill = false }: ChartProps) {
  const host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(host.current!);
    return () => observer.disconnect();
  }, []);

  const full = extent(series, 0);
  const xd: [number, number] | undefined = span && full ? [full[1] - span, full[1]] : (xDomain ?? full ?? undefined);
  const lo = xd?.[0];
  const hi = xd?.[1];
  const visible = useMemo(
    () => (lo === undefined || hi === undefined ? series : series.map((s) => ({ ...s, points: s.points.filter((p) => p[0] >= lo && p[0] <= hi) }))),
    [series, lo, hi],
  );
  const hasData = visible.some((s) => s.points.length > 0);

  const data = useMemo(() => toRows(visible), [visible]);
  let yd = yDomain;
  if (!yd && hasData) {
    const [a, b] = extent(visible, 1)!;
    yd = scaleLinear().domain([a, b]).nice(4).domain() as [number, number];
  }

  return (
    <figure className={cx("m-0 flex min-w-0 flex-col gap-1", fill && "min-h-0 flex-1")}>
      <figcaption className="flex min-h-4 flex-wrap items-center justify-between gap-2 text-caption text-(--text-faint)">
        <span>{yLabel}</span>
        {hasData && series.length > 0 && (
          <span className="flex flex-wrap gap-3 text-(--text-muted)">
            {series.map((s, i) => s.continuation ? null : (
              <span key={i} className="flex items-center gap-1.5">
                <span aria-hidden="true" className={cx("rounded-full", s.dots ? "size-2" : "h-0.5 w-3")} style={{ background: colorOf(s, i) }} />
                {s.label}
              </span>
            ))}
          </span>
        )}
      </figcaption>
      <div
        ref={host}
        role="img"
        aria-label={hasData ? `${label}. ${visible.map((s) => `${s.label}: ${s.points.length} points`).join(", ")}` : `${label}: ${emptyTitle}`}
        className={cx("relative min-w-0", fill && "flex-1")}
        style={{ minHeight }}
      >
        {hasData && xd && yd ? (
          <LineChart
            data={data}
            xDomain={[new Date(xd[0] * 1000), new Date(xd[1] * 1000)]}
            yDomain={yd}
            margin={MARGIN}
            aspectRatio=""
            className="!absolute inset-0"
            animationDuration={0}
            yDomainTween={false}
          >
            <Grid horizontal fadeHorizontal={false} rowTickValues={ticksOf(yd, 4)} strokeDasharray="0" />
            <XTicks domain={xd} />
            {visible.map((s, i) => (
              <Line
                key={i}
                dataKey={`s${i}`}
                stroke={colorOf(s, i)}
                strokeWidth={s.dots ? 0.001 : 1.75}
                curve={s.step ? curveStepAfter : curveLinear}
                showMarkers={s.dots}
                markers={DOT}
                connectNulls
                animate={false}
                fadeEdges={false}
                showHighlight={false}
              />
            ))}
            <YAxis numTicks={4} formatValue={format} />
            <ChartTooltip
              showDatePill={false}
              indicatorFadeEdges="none"
              panelStyle={{ backdropFilter: "none" }}
              content={({ point }) => (
                <div className="tabular min-w-36 px-3 py-2 text-caption">
                  <p className="m-0 mb-1 text-(--text-faint)">{xLabel}: {format(point.x as number)}</p>
                  {visible.map((s, i) => {
                    const y = point[`s${i}`];
                    if (typeof y !== "number") return null;
                    return (
                      <p key={i} className="m-0 flex items-center justify-between gap-4">
                        <span className="flex items-center gap-1.5 text-(--text-muted)">
                          <span aria-hidden="true" className="size-2 rounded-full" style={{ background: colorOf(s, i) }} />
                          {s.label}
                        </span>
                        <span className="font-semibold">{format(y)}</span>
                      </p>
                    );
                  })}
                </div>
              )}
            />
          </LineChart>
        ) : (
          <>
            <EmptyAxes width={size.w} height={size.h} xDomain={xd} yDomain={yDomain} />
            <div className="absolute flex" style={{ left: MARGIN.left, right: MARGIN.right, top: MARGIN.top, bottom: MARGIN.bottom }}>
              <EmptyState title={emptyTitle} compact>{emptyDetail}</EmptyState>
            </div>
          </>
        )}
      </div>
      <p className="m-0 text-center text-caption text-(--text-faint)">{xLabel}</p>
    </figure>
  );
}

/** Live sensor plot: same component, named for what it does. */
export const TimeSeriesChart = ChartFrame;

/** Commanded waveform: every series is drawn as a held step. */
export function StepChart({ series = [], ...rest }: ChartProps) {
  const stepped = useMemo(() => series.map((s) => ({ ...s, step: true })), [series]);
  return <ChartFrame {...rest} series={stepped} />;
}

/** Area for camera frames or processed video. Shows the empty state until children exist. */
export function Viewport({ label, emptyTitle, emptyDetail, fill = false, children }: {
  label: string;
  emptyTitle: string;
  emptyDetail?: string;
  fill?: boolean;
  children?: ReactNode;
}) {
  return (
    <div role="group" aria-label={label} className={cx("corner relative flex min-w-0 flex-col items-center justify-center overflow-hidden rounded-control bg-(--bg-sunken)", fill ? "min-h-0 flex-1" : "aspect-video")}>
      {children ?? <EmptyState title={emptyTitle}>{emptyDetail}</EmptyState>}
    </div>
  );
}
