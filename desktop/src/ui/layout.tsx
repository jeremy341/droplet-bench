/*
 * Layout primitives. Rhythm: 16 px between blocks, 20 px inside them, 4 px grid.
 * A Panel is a flat tinted block on the white page: no outline, no shadow.
 * Never put a Panel or ChannelCard inside another Panel.
 */
import { useId, type ReactNode } from "react";
import { Icon } from "../app/Icons";
import { cx } from "./cx";

/** One page. `fill` stretches the content to exactly the window height (plots, camera, workspace). */
export function Page({ title, description, actions, toolbar, fill = false, children }: {
  title: string;
  description?: string;
  actions?: ReactNode;
  toolbar?: ReactNode;
  fill?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cx("@container flex w-full flex-col gap-4", fill ? "min-h-0 flex-1" : "min-h-full shrink-0")}>
      <PageHeader title={title} description={description} actions={actions} />
      {toolbar}
      <div className={cx("flex flex-1 flex-col gap-4", fill && "min-h-0")}>{children}</div>
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <header className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h1 className="text-title font-semibold tracking-[-0.02em]">{title}</h1>
        {description && <p className="m-0 text-small text-(--text-muted)">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Main column plus a fixed-width aside. Stacks below 760 px of page width. */
export function Columns({ aside, children, fill = false, asideWidth = "md" }: {
  aside: ReactNode;
  children: ReactNode;
  fill?: boolean;
  asideWidth?: "sm" | "md" | "lg";
}) {
  const track = {
    sm: "@min-[760px]:grid-cols-[minmax(0,1fr)_16rem]",
    md: "@min-[760px]:grid-cols-[minmax(0,1fr)_19rem]",
    lg: "@min-[760px]:grid-cols-[minmax(0,1fr)_23rem]",
  }[asideWidth];
  return (
    <div className={cx("grid grid-cols-1 gap-4", track, fill ? "min-h-0 flex-1 grid-rows-[minmax(0,1fr)]" : "items-start")}>
      <div className={cx("flex min-w-0 flex-col gap-4", fill && "min-h-0")}>{children}</div>
      <div className={cx("flex min-w-0 flex-col gap-4", fill && "min-h-0 overflow-auto")}>{aside}</div>
    </div>
  );
}

/** Visible reason why controls are unavailable. */
export function Reason({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="m-0 flex items-center gap-1.5 text-caption text-(--text-faint)">
      <Icon name="lock" className="size-3.5 shrink-0" />
      {children}
    </p>
  );
}

/** Disables every native control inside when `lock` is set. The caller renders the reason. */
export function Lockable({ lock, describedBy, className, children }: {
  lock?: string;
  describedBy?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <fieldset disabled={!!lock} aria-describedby={lock ? describedBy : undefined} className={cx("m-0 min-w-0 border-0 p-0", className)}>
      {children}
    </fieldset>
  );
}

/**
 * Flat tinted block with an optional header. `lock="No board connected"` disables all controls in the
 * body and shows the reason. `flush` drops body padding (tables, lists). `fill` takes free height.
 */
export function Panel({ title, description, actions, footer, lock, flush = false, fill = false, className, children }: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  footer?: ReactNode;
  lock?: string;
  flush?: boolean;
  fill?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const header = !!(title || actions || lock);
  return (
    <section
      aria-labelledby={title ? `${id}-title` : undefined}
      className={cx("corner @container flex min-w-0 flex-col overflow-hidden rounded-card bg-(--bg-block)", fill && "min-h-0 flex-1", className)}
    >
      {header && (
        <header className="flex min-h-13 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-5 pt-3 pb-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
            {title && <h2 id={`${id}-title`} className="text-section font-semibold">{title}</h2>}
            {description && <p className="m-0 text-caption text-(--text-faint)">{description}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {lock && <Reason id={`${id}-lock`}>{lock}</Reason>}
            {actions}
          </div>
        </header>
      )}
      <Lockable lock={lock} describedBy={`${id}-lock`} className={cx("flex flex-col gap-3", !flush && (header ? "px-5 pt-1 pb-5" : "p-5"), fill && "min-h-0 flex-1 overflow-auto")}>
        {children}
      </Lockable>
      {footer && <footer className="border-t border-(--border-default) px-5 py-2.5 text-caption text-(--text-faint)">{footer}</footer>}
    </section>
  );
}

/** Titled group without a surface. */
export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-2">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <h2 className="text-section font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** A pump driver: name and facts on one line, its block(s) beneath. */
export function DriverGroup({ name, detail, actions, children }: {
  name: string;
  detail?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={name} className="flex min-w-0 flex-col gap-2">
      <header className="flex min-h-7 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-1">
        <h2 className="text-section font-semibold">{name}</h2>
        {detail && <span className="text-caption text-(--text-faint)">{detail}</span>}
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </header>
      {children}
    </section>
  );
}

/** Row of page or plot controls on its own block. Separate groups with <ToolbarDivider />. */
export function Toolbar({ label, lock, children }: { label: string; lock?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="toolbar" aria-label={label} className="corner flex min-h-13 flex-wrap items-center gap-3 rounded-card bg-(--bg-block) px-3 py-2">
      <Lockable lock={lock} describedBy={id} className="flex flex-1 flex-wrap items-center gap-2">{children}</Lockable>
      {lock && <Reason id={id}>{lock}</Reason>}
    </div>
  );
}

export const ToolbarDivider = () => <span aria-hidden="true" className="mx-1 h-5 w-px bg-(--border-strong)" />;
export const ToolbarSpacer = () => <span aria-hidden="true" className="flex-1" />;
