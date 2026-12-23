/* Read-only pieces: status, readouts, notices, empty states, lists and tables. */
import type { ReactNode } from "react";
import { Icon, type IconName } from "../app/Icons";
import { cx } from "./cx";

export type Tone = "ok" | "warn" | "fault" | "info" | "neutral";

/** A state in words. No pill and no traffic-light colour; only a fault is red, with an icon. */
export function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-small",
        tone === "fault" ? "font-semibold text-(--danger)" : tone === "neutral" ? "font-medium text-(--text-muted)" : "font-semibold",
      )}
    >
      {tone === "fault" && <Icon name="alert" className="size-3.5" />}
      {children}
    </span>
  );
}

export const Kbd = ({ children }: { children: ReactNode }) => (
  <kbd className="font-sans text-[11px] leading-4 whitespace-nowrap text-(--text-faint)">{children}</kbd>
);

const DASH = (
  <span className="font-medium text-(--text-faint)"><span aria-hidden="true">—</span><span className="sr-only">no data</span></span>
);

/** One measured value. `value={null}` renders a dash; never pass a sample number. */
export function Stat({ label, value, unit, hint, size = "md" }: {
  label: string;
  value: ReactNode | null;
  unit?: string;
  hint?: string;
  size?: "md" | "lg";
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="truncate text-caption text-(--text-faint)">{label}</span>
      <span className={cx("tabular flex items-baseline gap-1 whitespace-nowrap font-semibold", size === "lg" ? "text-reading-lg" : "text-reading")}>
        {value === null ? DASH : value}
        {unit && <span className="text-caption font-medium text-(--text-faint)">{unit}</span>}
      </span>
      {hint && <span className="text-caption text-(--text-faint)">{hint}</span>}
    </div>
  );
}

/** Stats side by side, set on the surface without boxes. */
export function StatRow({ children }: { children: ReactNode }) {
  return <div className="grid auto-cols-fr grid-flow-col gap-4">{children}</div>;
}

/** Label and value pairs (device information). null shows a dash. */
export function KeyValue({ items }: { items: { label: string; value: ReactNode | null; mono?: boolean }[] }) {
  return (
    <dl className="m-0 flex flex-col text-small">
      {items.map((i) => (
        <div key={i.label} className="flex min-h-8 items-center justify-between gap-3">
          <dt className="shrink-0 text-(--text-muted)">{i.label}</dt>
          <dd className={cx("m-0 min-w-0 py-1 text-right font-semibold break-words", i.mono && "tabular")}>{i.value ?? DASH}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One quiet line above the content. Only a fault is tinted. */
export function Notice({ tone, title, children, action }: { tone: Exclude<Tone, "ok">; title: string; children?: ReactNode; action?: ReactNode }) {
  const fault = tone === "fault";
  return (
    <div
      role={fault ? "alert" : "status"}
      className={cx("corner flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-control text-small", fault ? "bg-(--danger-soft) px-3.5 py-2.5" : "min-h-6")}
    >
      <Icon name={tone === "warn" || fault ? "alert" : "info"} className={cx("size-4 shrink-0", fault ? "text-(--danger)" : "text-(--text-faint)")} />
      <div className="min-w-0 flex-1">
        <span className={cx("font-semibold", fault && "text-(--danger)")}>{title}</span>
        {children && <span className="ml-2 text-(--text-muted)">{children}</span>}
      </div>
      {action}
    </div>
  );
}

const LINK = "rounded-tile text-small font-semibold text-(--accent-strong) underline-offset-4 hover:underline";

/** One line above controls that stay visible while no board is linked. */
export function NotConnected({ children = "Controls stay locked until a board is linked." }: { children?: ReactNode }) {
  return (
    <Notice tone="info" title="No board connected" action={<a href="#home" className={LINK}>Go to Home</a>}>
      {children}
    </Notice>
  );
}

/** Centred "nothing here" that fills the space it is given: a title, one line, at most one action. */
export function EmptyState({ title, children, action, icon, compact = false }: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  icon?: IconName;
  compact?: boolean;
}) {
  return (
    <div className={cx("flex w-full flex-1 flex-col items-center justify-center gap-1 px-4 text-center", compact ? "py-4" : "py-8")}>
      {icon && !compact && <Icon name={icon} className="mb-2 size-7 text-(--text-faint)" />}
      <p className={cx("m-0 font-semibold text-balance", compact ? "text-body" : "text-section")}>{title}</p>
      {children && <div className="max-w-[46ch] text-small text-pretty text-(--text-muted)">{children}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

/** Full-area state for a page that shows nothing without a board. Use inside <Page fill>. */
export function NotConnectedState({ children = "Connect the Multiboard to use this page." }: { children?: ReactNode }) {
  return (
    <EmptyState
      title="No board connected"
      action={
        <a href="#home" className="corner inline-flex h-9 items-center rounded-control bg-(--accent) px-4 text-small font-semibold text-(--on-accent) hover:bg-(--accent-hover)">
          Go to Home
        </a>
      }
    >
      {children}
    </EmptyState>
  );
}

/** Divided rows inside a flush Panel. */
export function List({ children, label }: { children: ReactNode; label: string }) {
  return <ul aria-label={label} className="m-0 flex list-none flex-col divide-y divide-(--border-default) p-0">{children}</ul>;
}

export function ListRow({ title, detail, leading, trailing, onClick, selected = false }: {
  title: ReactNode;
  detail?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  onClick?: () => void;
  selected?: boolean;
}) {
  const body = (
    <>
      {leading && <span className="shrink-0 text-(--text-muted)">{leading}</span>}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-body font-semibold">{title}</span>
        {detail && <span className="truncate text-caption text-(--text-faint)">{detail}</span>}
      </span>
    </>
  );
  const main = "flex min-w-0 flex-1 items-center gap-3 text-left";
  return (
    <li className={cx("flex min-h-12 items-center gap-3 px-5 py-1.5", selected && "bg-(--bg-accent-soft)", onClick && !selected && "hover:bg-(--bg-hover)")}>
      {onClick ? (
        <button type="button" onClick={onClick} aria-pressed={selected} className={cx(main, "rounded-tile")}>{body}</button>
      ) : (
        <div className={main}>{body}</div>
      )}
      {trailing && <div className="flex shrink-0 items-center gap-2">{trailing}</div>}
    </li>
  );
}

export interface Column<Row> {
  key: string;
  header: string;
  cell: (row: Row) => ReactNode;
  align?: "right";
  mono?: boolean;
  width?: string;
}

/** Data table for a flush Panel. `empty` shows below the head when there are no rows. */
export function Table<Row>({ label, columns, rows, rowKey, empty, selectedKey, dense = false }: {
  label: string;
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  empty: ReactNode;
  selectedKey?: string;
  /** 36 px rows instead of 44 px. */
  dense?: boolean;
}) {
  const edge = "px-3 first:pl-5 last:pr-5";
  return (
    <div className="min-w-0 overflow-auto">
      <table aria-label={label} className="w-full border-collapse text-left text-small">
        {/* Sticky head paints the block colour so rows pass under it. */}
        <thead className="sticky top-0 bg-(--bg-block)">
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" style={{ width: c.width }} className={cx(edge, "h-8 text-caption font-medium whitespace-nowrap text-(--text-faint)", c.align === "right" && "text-right")}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} aria-selected={selectedKey === undefined ? undefined : rowKey(row) === selectedKey} className="border-t border-(--border-default) aria-selected:bg-(--bg-accent-soft)">
              {columns.map((c) => (
                <td key={c.key} className={cx(edge, "py-1", dense ? "h-9" : "h-11", c.align === "right" && "text-right", c.mono && "tabular")}>{c.cell(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <div className="flex border-t border-(--border-default)">{empty}</div>}
    </div>
  );
}
