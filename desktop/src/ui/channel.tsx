/* Output channels. A channel that is on gets a tinted row and a bold value; no badge, no coloured dot. */
import { useId, type ReactNode } from "react";
import { cx } from "./cx";
import { Toggle } from "./controls";
import { NumberField, Slider } from "./fields";
import { Lockable, Reason } from "./layout";

const ROW_GRID = "grid items-center gap-x-4";
const VALUE_COLS = "grid-cols-[minmax(3.25rem,auto)_minmax(0,1fr)_6rem]";
const CHANNEL_COLS = "grid-cols-[minmax(3.25rem,auto)_minmax(0,1fr)_6rem_4.25rem]";

/**
 * Label, slider and number box on one 52 px line, for a frequency or an amplitude.
 * With `onToggle` it is a channel row and ends in the output switch.
 */
export function ChannelRow({ label, name, value, min, max, step = 1, unit, on, onToggle, toggleDisabled, disabled, onChange, onCommit }: {
  /** Visible identifier, e.g. "CH1" or "Frequency". */
  label: string;
  /** Accessible name of the value control, e.g. "CH1 amplitude". */
  name: string;
  value: number | null;
  min: number;
  max: number;
  step?: number;
  unit: string;
  /** Output state; `null` is unknown. Only used with `onToggle`. */
  on?: boolean | null;
  onToggle?: (next: boolean) => void;
  toggleDisabled?: boolean;
  disabled?: boolean;
  onChange: (value: number) => void;
  /** Fires on release, key up or number commit. Send hardware commands here. */
  onCommit?: (value: number) => void;
}) {
  const active = on === true;
  return (
    <div
      data-on={active || undefined}
      className={cx(ROW_GRID, onToggle ? CHANNEL_COLS : VALUE_COLS, "corner min-h-13 rounded-control px-3", active && "bg-(--bg-accent-soft)")}
    >
      <span className={cx("text-body whitespace-nowrap", active ? "font-semibold" : "font-medium")}>{label}</span>
      <Slider label={name} value={value} min={min} max={max} step={step} unit={unit} disabled={disabled} onChange={onChange} onCommit={onCommit} />
      <NumberField
        label={`${name} value`}
        hideLabel
        className={cx(active && "[&_input]:font-bold")}
        value={value}
        min={min}
        max={max}
        step={step}
        unit={unit}
        disabled={disabled}
        onChange={(v) => { onChange(v); onCommit?.(v); }}
      />
      {onToggle && (
        <span className="justify-self-end">
          <Toggle label={`${label} output`} hideLabel checked={on ?? null} onChange={onToggle} disabled={toggleDisabled} />
        </span>
      )}
    </div>
  );
}

/**
 * One output channel as its own block: identifier, name, output switch, then its controls.
 * `on={null}` means the output state is unknown. `lock` disables everything and shows why.
 */
export function ChannelCard({ channel, name, on, onToggle, status, lock, children }: {
  /** Identifier used everywhere, e.g. "CH1". */
  channel: string;
  name?: string;
  on: boolean | null;
  onToggle: (next: boolean) => void;
  status?: ReactNode;
  lock?: string;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <article
      aria-label={name ? `${channel} ${name}` : channel}
      className={cx("corner @container flex min-w-0 flex-col rounded-card", on ? "bg-(--bg-accent-soft)" : "bg-(--bg-block)")}
    >
      <Lockable lock={lock} describedBy={`${id}-lock`} className="flex flex-col gap-3 p-4">
        <header className="flex items-center gap-2">
          <span className="tabular text-body font-semibold">{channel}</span>
          {name && <span className="min-w-0 truncate text-small text-(--text-muted)">{name}</span>}
          <span className="ml-auto flex items-center gap-2">
            {status}
            <Toggle label={`${channel} output`} hideLabel checked={on} onChange={onToggle} />
          </span>
        </header>
        {children}
        {lock && <Reason id={`${id}-lock`}>{lock}</Reason>}
      </Lockable>
    </article>
  );
}
