/* Form fields. Every field takes a label; pass hideLabel when the surrounding row already names it. */
import * as SelectPrimitive from "@radix-ui/react-select";
import { useEffect, useId, useState, type CSSProperties, type InputHTMLAttributes, type ReactNode } from "react";
import { Icon } from "../app/Icons";
import { cx } from "./cx";
import type { Option } from "./controls";

const WELL =
  "corner flex h-9 min-w-0 items-center rounded-control bg-(--bg-raised) shadow-(--shadow-control) focus-within:shadow-[inset_0_0_0_1px_var(--accent),0_0_0_3px_var(--focus-ring)] has-disabled:opacity-60";
// The well draws the focus ring, so the input itself has no outline.
const INPUT = "h-full w-full min-w-0 border-0 bg-transparent px-3 text-small !outline-none placeholder:text-(--text-faint) disabled:cursor-not-allowed";

interface FieldProps {
  label: string;
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  className?: string;
}

export function Field({ label, hideLabel, hint, error, className, children }: FieldProps & {
  children: (ids: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={cx("flex min-w-0 flex-col gap-1", className)}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "text-caption font-medium text-(--text-muted)"}>{label}</label>
      {children({ id, "aria-describedby": note ? `${id}-note` : undefined, "aria-invalid": error ? true : undefined })}
      {note && <p id={`${id}-note`} className={cx("m-0 text-caption", error ? "text-(--status-fault)" : "text-(--text-faint)")}>{note}</p>}
    </div>
  );
}

export function TextField({ label, hideLabel, hint, error, className, ...rest }: FieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, "className">) {
  return (
    <Field label={label} hideLabel={hideLabel} hint={hint} error={error} className={className}>
      {(ids) => (
        <span className={WELL}>
          <input {...rest} {...ids} className={INPUT} />
        </span>
      )}
    </Field>
  );
}

interface NumberProps {
  value: number | null;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  placeholder?: string;
}

/**
 * Number with unit. `onChange` fires on Enter, blur or arrow keys, never per keystroke,
 * and the value is clamped to min/max. `value={null}` shows an empty field.
 */
export function NumberField({ label, hideLabel, hint, error, className, value, onChange, min, max, step = 1, unit, disabled, placeholder = "—" }: FieldProps & NumberProps) {
  const text = value === null ? "" : String(value);
  const [draft, setDraft] = useState(text);
  useEffect(() => setDraft(text), [text]);

  const commit = (raw: string) => {
    const n = Number(raw);
    if (raw.trim() === "" || !Number.isFinite(n)) {
      setDraft(text);
      return;
    }
    const next = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
    setDraft(String(next));
    if (next !== value) onChange(next);
  };

  return (
    <Field label={label} hideLabel={hideLabel} hint={hint} error={error} className={className}>
      {(ids) => (
        <span className={WELL}>
          <input
            {...ids}
            type="text"
            inputMode="decimal"
            disabled={disabled}
            placeholder={placeholder}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => commit(draft)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit(draft);
              if (e.key === "Escape") setDraft(text);
              if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                const base = Number(draft) || (min ?? 0);
                commit(String(Number((base + (e.key === "ArrowUp" ? step : -step)).toFixed(6))));
              }
            }}
            className={cx(INPUT, "tabular text-right font-semibold", unit && "pr-1.5")}
          />
          {unit && value !== null && <span className="pr-3 text-caption text-(--text-faint)">{unit}</span>}
        </span>
      )}
    </Field>
  );
}

interface SliderProps {
  value: number | null;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  /** Fires while dragging. */
  onChange: (value: number) => void;
  /** Fires on release or key up. Send hardware commands here. */
  onCommit?: (value: number) => void;
}

export function Slider({ label, value, min, max, step = 1, unit, disabled, onChange, onCommit }: SliderProps & { label: string }) {
  const v = value ?? min;
  const fill = value !== null && max > min ? ((v - min) / (max - min)) * 100 : 0;
  return (
    <input
      type="range"
      aria-label={label}
      aria-valuetext={value === null ? "no value" : `${value}${unit ? ` ${unit}` : ""}`}
      min={min}
      max={max}
      step={step}
      value={v}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
      onPointerUp={(e) => onCommit?.(Number(e.currentTarget.value))}
      onKeyUp={(e) => e.key !== "Tab" && onCommit?.(Number(e.currentTarget.value))}
      className="ui-range"
      data-empty={value === null || undefined}
      style={{ "--fill": `${fill}%` } as CSSProperties}
    />
  );
}

/** Label, slider and number box bound to one value. */
export function SliderField({ label, value, min, max, step, unit, disabled, hint, onChange, onCommit }: SliderProps & { label: string; hint?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span aria-hidden="true" className="text-caption font-medium text-(--text-muted)">{label}</span>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <Slider label={label} value={value} min={min} max={max} step={step} unit={unit} disabled={disabled} onChange={onChange} onCommit={onCommit} />
        </div>
        <NumberField
          label={`${label} value`}
          hideLabel
          className="w-24 shrink-0"
          value={value}
          min={min}
          max={max}
          step={step}
          unit={unit}
          disabled={disabled}
          onChange={(n) => { onChange(n); onCommit?.(n); }}
        />
      </div>
      {hint && <p className="m-0 text-caption text-(--text-faint)">{hint}</p>}
    </div>
  );
}

/** Styled listbox (Radix). An empty `value` shows the placeholder; option values must not be "". */
export function Select<T extends string>({ label, hideLabel, hint, error, className, value, options, onChange, placeholder = "Select", disabled }: FieldProps & {
  value: T | "";
  options: Option<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <Field label={label} hideLabel={hideLabel} hint={hint} error={error} className={className}>
      {(ids) => (
        <SelectPrimitive.Root value={value} disabled={disabled} onValueChange={(v) => onChange(v as T)}>
          <SelectPrimitive.Trigger
            {...ids}
            className={cx(WELL, "w-full justify-between gap-2 pr-2.5 pl-3 text-left text-small font-medium disabled:cursor-not-allowed disabled:opacity-60 data-placeholder:text-(--text-faint)")}
          >
            <span className="min-w-0 truncate">
              <SelectPrimitive.Value placeholder={placeholder} />
            </span>
            <Icon name="chevronDown" className="size-3.5 shrink-0 text-(--text-faint)" />
          </SelectPrimitive.Trigger>
          <SelectPrimitive.Portal>
            <SelectPrimitive.Content
              position="popper"
              sideOffset={4}
              className="corner z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) origin-(--radix-select-content-transform-origin) overflow-hidden rounded-control bg-(--bg-raised) shadow-(--shadow-floating) transition-[opacity,transform] duration-150 [transition-timing-function:var(--ease-out)] starting:scale-[0.97] starting:opacity-0"
            >
              <SelectPrimitive.Viewport className="p-1">
                {options.map((o) => (
                  <SelectPrimitive.Item
                    key={o.value}
                    value={o.value}
                    disabled={o.disabled}
                    className="flex h-8 cursor-pointer items-center justify-between gap-4 rounded-tile px-2.5 text-small whitespace-nowrap outline-none select-none data-disabled:opacity-45 data-highlighted:bg-(--bg-hover) data-[state=checked]:font-semibold"
                  >
                    <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                    <SelectPrimitive.ItemIndicator>
                      <Icon name="check" className="size-3.5 text-(--accent)" />
                    </SelectPrimitive.ItemIndicator>
                  </SelectPrimitive.Item>
                ))}
              </SelectPrimitive.Viewport>
            </SelectPrimitive.Content>
          </SelectPrimitive.Portal>
        </SelectPrimitive.Root>
      )}
    </Field>
  );
}
