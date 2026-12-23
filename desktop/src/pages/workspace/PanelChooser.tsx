import { useEffect, useRef } from "react";
import { Icon } from "../../app/Icons";
import { Button } from "../../ui";
import { cx } from "../../ui/cx";
import { PANELS, type PanelId } from "./store";

/** Lives inside the affected slot; the other slot's panel cannot be picked twice. Escape cancels. */
export function PanelChooser({ side, current, taken, onChoose, onCancel }: {
  side: "left" | "right";
  current: PanelId | null;
  taken: PanelId | null;
  onChoose: (panel: PanelId) => void;
  onCancel: () => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => list.current?.querySelector<HTMLButtonElement>("button[aria-pressed=true], button:enabled")?.focus(), []);

  return (
    <div
      ref={list}
      role="group"
      aria-label={`Choose the ${side} panel`}
      onKeyDown={(e) => e.key === "Escape" && onCancel()}
      className="m-auto flex w-full max-w-64 flex-col gap-1 p-4"
    >
      <p className="m-0 mb-2 text-center text-section font-semibold">Choose the {side} panel</p>
      {(Object.keys(PANELS) as PanelId[]).map((id) => (
        <button
          key={id}
          type="button"
          disabled={id === taken}
          aria-pressed={id === current}
          onClick={() => onChoose(id)}
          className={cx(
            "corner flex h-11 items-center gap-3 rounded-control px-3 text-left text-body font-semibold transition-[background-color,transform] duration-100 [transition-timing-function:var(--ease-out)] enabled:active:scale-[0.97] disabled:cursor-not-allowed disabled:text-(--text-faint)",
            id === current ? "bg-(--bg-accent-soft) text-(--accent-strong)" : "enabled:hover:bg-(--bg-hover)",
          )}
        >
          <Icon name={PANELS[id].icon} className="size-[18px] shrink-0" />
          <span className="min-w-0 flex-1 truncate">{PANELS[id].label}</span>
          {id === taken && <span className="text-caption font-medium">{side === "left" ? "On the right" : "On the left"}</span>}
          {id === current && <Icon name="check" className="size-4 shrink-0" />}
        </button>
      ))}
      <Button variant="ghost" onClick={onCancel} className="mt-2 self-center">Cancel</Button>
    </div>
  );
}
