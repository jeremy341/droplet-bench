import { useId } from "react";
import { useInstrument } from "../../app/instrument";
import { Checkbox, Panel, Toggle } from "../../ui";
import { cx } from "../../ui/cx";
import { MAX_SELECTED, MEASUREMENTS, type SensorSettings } from "./model";

const reading = (v: number) => (Math.abs(v) >= 1000 ? v.toFixed(0) : v.toFixed(2));

/** Which signals to plot, with the current reading of each (a dash until a board sends one). */
export function MeasurementPanel({ settings, update }: { settings: SensorSettings; update: (patch: Partial<SensorSettings>) => void }) {
  const id = useId();
  const { selected, hideInactive } = settings;
  const { board } = useInstrument();
  const detected = board?.sensors.detected;
  const rows = MEASUREMENTS.filter((m) => !hideInactive || (detected ? detected.includes(m.id) : m.active) || selected.includes(m.id));
  const full = selected.length >= MAX_SELECTED;

  return (
    <Panel
      title="Measurements"
      fill
      flush
      actions={
        <span title={`Plot up to ${MAX_SELECTED}. With two boards, the same signal is compared.`} className="tabular text-caption text-(--text-faint)">
          {selected.length} of {MAX_SELECTED}
        </span>
      }
      footer={
        <div className="flex flex-col gap-1">
          {board?.sensors.volumeUl.liquid_flow !== undefined && (
            <p className="tabular m-0 text-caption text-(--text-muted)">Total volume {board.sensors.volumeUl.liquid_flow.toFixed(1)} µL</p>
          )}
          <Toggle label="Hide inactive sensors" checked={hideInactive} onChange={(next) => update({ hideInactive: next })} />
        </div>
      }
    >
      <ul aria-label="Measurements" className="m-0 flex list-none flex-col p-0 px-2 pb-1">
        {rows.map((m) => {
          const checked = selected.includes(m.id);
          const value = board?.sensors.latest[m.id];
          const volume = board?.sensors.volumeUl[m.id];
          const blocked = !checked && full;
          return (
            <li key={m.id}>
              <label
                htmlFor={`${id}-${m.id}`}
                title={blocked ? `Untick one first: up to ${MAX_SELECTED} plots` : undefined}
                className={cx(
                  "corner flex min-h-10 items-center gap-3 rounded-control px-3",
                  checked && "bg-(--bg-accent-soft)",
                  blocked ? "cursor-not-allowed" : "cursor-pointer",
                  !blocked && !checked && "hover:bg-(--bg-hover)",
                )}
              >
                <Checkbox
                  id={`${id}-${m.id}`}
                  checked={checked}
                  disabled={blocked}
                  onChange={() => update({ selected: checked ? selected.filter((s) => s !== m.id) : [...selected, m.id] })}
                />
                <span className={cx("min-w-0 flex-1 truncate text-small", checked ? "font-semibold" : "font-medium", blocked && "text-(--text-faint)")}>{m.label}</span>
                <span className="tabular flex shrink-0 items-baseline gap-2" title={volume === undefined ? undefined : `Total volume ${volume.toFixed(1)} µL`}>
                  {value === undefined ? (
                    <span className="text-body text-(--text-faint)"><span aria-hidden="true">—</span><span className="sr-only">no data</span></span>
                  ) : (
                    <span className="text-body font-semibold">{reading(value)}</span>
                  )}
                  <span className="w-11 text-caption text-(--text-faint)">{m.unit}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
