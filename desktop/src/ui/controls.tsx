/* Buttons, switches, checkboxes, one-of-few choices, tabs and tooltips. All flat: no raised edges. */
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { useRef, type ButtonHTMLAttributes, type KeyboardEvent, type ReactElement, type ReactNode } from "react";
import { Icon } from "../app/Icons";
import { cx } from "./cx";

export type ButtonVariant = "default" | "primary" | "danger" | "stop" | "ghost";

const BUTTON: Record<ButtonVariant, string> = {
  default: "bg-(--bg-raised) text-(--text-default) shadow-(--shadow-control) enabled:hover:bg-(--bg-hover) disabled:text-(--text-faint) disabled:shadow-[inset_0_0_0_1px_var(--border-default)] disabled:opacity-70",
  primary: "bg-(--accent) text-(--on-accent) enabled:hover:bg-(--accent-hover) disabled:opacity-45",
  danger: "bg-(--bg-raised) text-(--danger) shadow-[inset_0_0_0_1px_var(--danger-border)] enabled:hover:bg-(--danger-soft) disabled:opacity-50",
  /* Stop all and emergency stops: solid red when it can act, a quiet outline when it cannot. */
  stop: "bg-(--danger) text-white enabled:hover:bg-(--danger-hover) disabled:bg-transparent disabled:text-(--danger) disabled:opacity-55 disabled:shadow-[inset_0_0_0_1px_var(--danger-border)]",
  ghost: "text-(--text-muted) enabled:hover:bg-(--bg-hover) enabled:hover:text-(--text-default) disabled:opacity-45",
};

const PRESS = "transition-[background-color,color,transform] duration-100 [transition-timing-function:var(--ease-out)] enabled:active:scale-[0.97] disabled:cursor-not-allowed";

/** 36 px (sm: 32 px). One primary per page. `danger`/`stop` only for stop, delete and recovery. */
export function Button({ variant = "default", size = "md", icon, className, children, ...rest }: {
  variant?: ButtonVariant;
  size?: "sm" | "md";
  icon?: ReactNode;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        "corner inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control text-small font-semibold [font-variation-settings:'ROND'_70]",
        size === "sm" ? "h-8 px-3" : "h-9 px-3.5",
        PRESS,
        BUTTON[variant],
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
}

/** Square icon button. `label` is required and becomes the accessible name and tooltip. */
export function IconButton({ label, icon, variant = "ghost", className, ...rest }: {
  label: string;
  icon: ReactNode;
  variant?: ButtonVariant;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cx("corner grid size-9 shrink-0 place-items-center rounded-control", PRESS, BUTTON[variant], className)}
    >
      {icon}
    </button>
  );
}

/** On/off output switch with ON/OFF text. `checked={null}` means unknown. */
export function Toggle({ label, checked, onChange, disabled, hideLabel = false }: {
  label: string;
  checked: boolean | null;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  hideLabel?: boolean;
}) {
  const on = checked === true;
  return (
    <SwitchPrimitive.Root
      checked={on}
      onCheckedChange={onChange}
      disabled={disabled}
      aria-label={hideLabel ? label : undefined}
      className="group inline-flex min-h-9 items-center gap-2 rounded-control text-small font-medium disabled:cursor-not-allowed"
    >
      {!hideLabel && <span>{label}</span>}
      <span
        aria-hidden="true"
        className={cx(
          "relative h-5 w-9 shrink-0 rounded-full transition-colors duration-150 group-disabled:opacity-50",
          on ? "bg-(--accent)" : "bg-[#cfcfca]",
        )}
      >
        <SwitchPrimitive.Thumb className="absolute top-0.5 left-0.5 block size-4 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.2)] transition-transform duration-150 [transition-timing-function:var(--ease-out)] data-[state=checked]:translate-x-4" />
      </span>
      <span aria-hidden="true" className={cx("w-7 text-left text-caption", on ? "font-semibold text-(--text-default)" : "font-medium text-(--text-faint)")}>
        {checked === null ? "" : on ? "ON" : "OFF"}
      </span>
    </SwitchPrimitive.Root>
  );
}

export function Checkbox({ checked, onChange, disabled, label, id }: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  /** Accessible name. Omit when a <label htmlFor={id}> names it. */
  label?: string;
  id?: string;
}) {
  return (
    <CheckboxPrimitive.Root
      id={id}
      checked={checked}
      disabled={disabled}
      aria-label={label}
      onCheckedChange={(v) => onChange(v === true)}
      className="grid size-[18px] shrink-0 place-items-center rounded-[5px] bg-(--bg-raised) text-(--on-accent) shadow-(--shadow-control) data-[state=checked]:bg-(--accent) data-[state=checked]:shadow-none disabled:cursor-not-allowed disabled:opacity-45"
    >
      <CheckboxPrimitive.Indicator>
        <Icon name="check" className="size-3.5" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export interface Option<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

/** Arrow, Home and End keys move and select within a one-of-many row. */
function useRoving<T extends string>(options: Option<T>[], value: T, onChange: (v: T) => void) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  return {
    ref: (v: T) => (el: HTMLButtonElement | null) => { refs.current[v] = el; },
    onKeyDown: (e: KeyboardEvent) => {
      const enabled = options.filter((o) => !o.disabled);
      const i = enabled.findIndex((o) => o.value === value);
      const next =
        e.key === "ArrowRight" || e.key === "ArrowDown" ? enabled[(i + 1) % enabled.length]
        : e.key === "ArrowLeft" || e.key === "ArrowUp" ? enabled[(i - 1 + enabled.length) % enabled.length]
        : e.key === "Home" ? enabled[0]
        : e.key === "End" ? enabled[enabled.length - 1]
        : undefined;
      if (!next) return;
      e.preventDefault();
      onChange(next.value);
      refs.current[next.value]?.focus();
    },
  };
}

const TRACK = "corner inline-flex shrink-0 gap-0.5 rounded-control bg-(--bg-sunken) p-0.5";
const SEGMENT = "corner h-8 rounded-tile px-3 text-small whitespace-nowrap transition-colors duration-100 disabled:cursor-not-allowed disabled:opacity-45";
const SEGMENT_ON = "bg-(--bg-raised) font-semibold text-(--text-default) shadow-[0_1px_2px_rgb(20_20_24/0.08),0_0_0_1px_var(--border-default)]";
const SEGMENT_OFF = "font-medium text-(--text-muted) enabled:hover:text-(--text-default)";

/** Compact one-of-few choice (mode, unit, time window). */
export function Segmented<T extends string>({ label, value, options, onChange, disabled }: {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  const roving = useRoving(options, value, onChange);
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={roving.onKeyDown} className={TRACK}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            ref={roving.ref(o.value)}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            disabled={disabled || o.disabled}
            onClick={() => onChange(o.value)}
            className={cx(SEGMENT, selected ? SEGMENT_ON : SEGMENT_OFF)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** View tabs. Renders the tab list and the panel for the current value. */
export function Tabs<T extends string>({ label, value, options, onChange, children, className }: {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <TabsPrimitive.Root value={value} onValueChange={(v) => onChange(v as T)} className={cx("flex min-w-0 flex-col gap-3", className)}>
      <TabsPrimitive.List aria-label={label} className={cx(TRACK, "self-start")}>
        {options.map((o) => (
          <TabsPrimitive.Trigger key={o.value} value={o.value} disabled={o.disabled} className={cx(SEGMENT, o.value === value ? SEGMENT_ON : SEGMENT_OFF)}>
            {o.label}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      <TabsPrimitive.Content value={value} className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        {children}
      </TabsPrimitive.Content>
    </TabsPrimitive.Root>
  );
}

/** Mounted once in App. */
export function TooltipProvider({ children }: { children: ReactNode }) {
  return <TooltipPrimitive.Provider delayDuration={350} skipDelayDuration={300}>{children}</TooltipPrimitive.Provider>;
}

/** Hover or focus hint. The child must be a single element that forwards its ref (button, a). */
export function Tooltip({ content, side = "top", children }: {
  content: ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  children: ReactElement;
}) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={8}
          className="corner z-50 max-w-64 origin-(--radix-tooltip-content-transform-origin) rounded-tile bg-(--text-default) px-2.5 py-1.5 text-caption font-medium text-white shadow-(--shadow-floating) transition-[opacity,transform] duration-125 [transition-timing-function:var(--ease-out)] data-[state=delayed-open]:starting:scale-95 data-[state=delayed-open]:starting:opacity-0"
        >
          {content}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
