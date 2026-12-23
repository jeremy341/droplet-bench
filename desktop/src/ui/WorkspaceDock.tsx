/*
 * Two-slot workspace with fluid docking.
 *
 * Drag a panel by its title to the left or right third to dock it there, or drop it in the middle to
 * float it over the other one. The target zone is previewed and the other panel makes room before
 * release. The divider resizes the two sides. Geometry is normalised to the host box (0..1), so it
 * scales with the window. Motion comes from the damped spring in ./spring (reduced motion snaps).
 *
 * An empty slot has no header: its body owns the whole block.
 *
 * Keyboard: on a panel title, ArrowLeft / ArrowRight dock, ArrowUp or Home float, Escape cancels a
 * drag. On the divider, arrows resize, Home / End go to the limits, Enter resets to half.
 */
import { DotsSixVertical } from "@phosphor-icons/react/dist/csr/DotsSixVertical";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { cx } from "./cx";
import { DOCK_SPRING, useSpringVector } from "./spring";

export type DockSide = "left" | "right";
export type DockZone = DockSide | "float";

export interface DockPane {
  /** Stable identity: a panel keeps its DOM and state when it moves. */
  id: string;
  title: string;
  icon?: ReactNode;
  actions?: ReactNode;
  /** Empty slots have no header and cannot be dragged. */
  movable: boolean;
  body: ReactNode;
}

interface Point {
  x: number;
  y: number;
}
interface Rect extends Point {
  w: number;
  h: number;
}
interface Drag extends Point {
  side: DockSide;
  zone: DockZone;
}

const FLOAT_W = 0.48;
const FLOAT_H = 0.88;
/** Widest share limits, as in backend/workspace/persistence.py. */
const MIN = 0.2;
/** Narrowest side in px that still holds compact controls. */
const MIN_PX = 320;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const opposite = (s: DockSide): DockSide => (s === "left" ? "right" : "left");
const percent = (r: Rect) => ({ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` });

function PaneBox({ rect, instant, raised, side, label, children }: {
  rect: Rect;
  instant: boolean;
  raised: boolean;
  side: DockSide;
  label: string;
  children: ReactNode;
}) {
  const [x, y, w, h] = useSpringVector([rect.x, rect.y, rect.w, rect.h], DOCK_SPRING, instant);
  return (
    <section aria-label={label} data-side={side} data-floating={raised} className={cx("absolute flex p-1.5", raised && "z-10")} style={percent({ x, y, w, h })}>
      <div
        className={cx(
          "corner flex min-w-0 flex-1 flex-col overflow-hidden rounded-card transition-[opacity,transform,box-shadow] duration-200 [transition-timing-function:var(--ease-out)] starting:scale-[0.98] starting:opacity-0 motion-reduce:transition-none",
          raised ? "bg-(--bg-raised) shadow-(--shadow-floating)" : "bg-(--bg-block)",
        )}
      >
        {children}
      </div>
    </section>
  );
}

export function WorkspaceDock({ panes, floating, ratio, onMove, onRatioChange }: {
  panes: Record<DockSide, DockPane>;
  floating: DockSide | null;
  ratio: number;
  onMove: (side: DockSide, zone: DockZone) => void;
  onRatioChange: (ratio: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ id: number; side: DockSide; dx: number; dy: number; start: Point } | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const handles = useRef<Record<string, HTMLButtonElement | null>>({});
  const refocus = useRef<string | null>(null);
  const [drag, setDragState] = useState<Drag | null>(null);
  const [resizing, setResizing] = useState(false);
  const [floatAt, setFloatAt] = useState<Point>({ x: 0.5, y: 0.08 });
  const [width, setWidth] = useState(1000);
  const [message, setMessage] = useState("");

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width || 1));
    observer.observe(host.current!);
    return () => observer.disconnect();
  }, []);

  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    const cancel = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      gesture.current = null;
      setDrag(null);
    };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [dragging]);

  // Swapping reorders the DOM, which can drop focus from the moved handle.
  useLayoutEffect(() => {
    if (!refocus.current) return;
    handles.current[refocus.current]?.focus();
    refocus.current = null;
  });

  const lo = Math.min(0.5, Math.max(MIN, MIN_PX / width));
  const hi = 1 - lo;
  const left = clamp(ratio, lo, hi);
  const share = (side: DockSide) => (side === "left" ? left : 1 - left);
  const full: Rect = { x: 0, y: 0, w: 1, h: 1 };
  const column = (at: DockSide, w: number): Rect => ({ x: at === "left" ? 0 : 1 - w, y: 0, w, h: 1 });

  function rectFor(side: DockSide): Rect {
    if (drag) {
      if (side === drag.side) return { x: drag.x, y: drag.y, w: FLOAT_W, h: FLOAT_H };
      return drag.zone === "float" ? full : column(opposite(drag.zone), 1 - share(drag.side));
    }
    if (floating) return side === floating ? { ...floatAt, w: FLOAT_W, h: FLOAT_H } : full;
    return column(side, share(side));
  }

  function setDrag(next: Drag | null) {
    dragRef.current = next;
    setDragState(next);
  }

  function move(side: DockSide, zone: DockZone) {
    setMessage(zone === "float" ? `${panes[side].title} is floating` : `${panes[side].title} docked ${zone}`);
    onMove(side, zone);
  }

  function local(e: PointerEvent): Point {
    const r = host.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / Math.max(1, r.width), y: (e.clientY - r.top) / Math.max(1, r.height) };
  }

  function down(side: DockSide, e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    const r = host.current!.getBoundingClientRect();
    const box = e.currentTarget.closest("section")!.getBoundingClientRect();
    // Keep the grab point inside the floating-size panel.
    gesture.current = { id: e.pointerId, side, dx: Math.min((e.clientX - box.left) / r.width, FLOAT_W * 0.8), dy: (e.clientY - box.top) / r.height, start: local(e) };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function track(e: PointerEvent<HTMLButtonElement>) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const p = local(e);
    // Small threshold so a click on the title does not start a drag.
    if (!dragRef.current && Math.hypot(p.x - g.start.x, p.y - g.start.y) < 0.012) return;
    setDrag({
      side: g.side,
      x: clamp(p.x - g.dx, 0, 1 - FLOAT_W),
      y: clamp(p.y - g.dy, 0, 1 - FLOAT_H),
      zone: p.x < 0.3 ? "left" : p.x > 0.7 ? "right" : "float",
    });
  }

  function end(e: PointerEvent, cancel = false) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    gesture.current = null;
    const next = dragRef.current;
    setDrag(null);
    if (cancel || !next) return;
    setFloatAt({ x: next.x, y: next.y });
    move(next.side, next.zone);
  }

  function handleKey(side: DockSide, e: KeyboardEvent) {
    const zone: DockZone | null = e.key === "ArrowLeft" ? "left" : e.key === "ArrowRight" ? "right" : e.key === "ArrowUp" || e.key === "Home" ? "float" : null;
    if (!zone) return;
    e.preventDefault();
    refocus.current = panes[side].id;
    move(side, zone);
  }

  function dividerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.focus();
    e.currentTarget.setPointerCapture(e.pointerId);
    setResizing(true);
  }

  function dividerKey(e: KeyboardEvent) {
    const next = e.key === "ArrowLeft" ? left - 0.02 : e.key === "ArrowRight" ? left + 0.02 : e.key === "Home" ? lo : e.key === "End" ? hi : e.key === "Enter" ? 0.5 : null;
    if (next === null) return;
    e.preventDefault();
    onRatioChange(clamp(next, lo, hi));
  }

  const preview = drag && drag.zone !== "float" ? column(drag.zone, share(drag.side)) : null;

  return (
    <div className="-m-1.5 flex min-h-[420px] flex-1 flex-col">
      <div ref={host} className={cx("relative min-h-0 flex-1", (drag || resizing) && "select-none")} data-preview={drag?.zone ?? ""}>
        {preview && (
          <div aria-hidden="true" className="absolute flex p-1.5" style={percent(preview)}>
            <div className="corner flex flex-1 items-end justify-center rounded-card bg-(--bg-accent-soft) pb-3 text-small font-semibold text-(--accent-strong)">
              Dock {drag!.zone}
            </div>
          </div>
        )}
        {(["left", "right"] as const).map((side) => {
          const pane = panes[side];
          const lifted = drag?.side === side || (!drag && floating === side);
          return (
            <PaneBox key={pane.id} label={`${pane.title}, ${side} slot`} side={side} rect={rectFor(side)} instant={resizing} raised={lifted}>
              {pane.movable && (
                <header className="flex h-12 shrink-0 items-center gap-0.5 px-1.5">
                  <h2 className="flex h-9 min-w-0 flex-1">
                    <button
                      ref={(el) => { handles.current[pane.id] = el; }}
                      type="button"
                      aria-label={`Move ${pane.title}, ${lifted ? "floating" : `docked ${side}`}`}
                      aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp"
                      title="Drag to move. Arrow keys: left, right, up to float."
                      onPointerDown={(e) => down(side, e)}
                      onPointerMove={track}
                      onPointerUp={(e) => end(e)}
                      onPointerCancel={(e) => end(e, true)}
                      onLostPointerCapture={(e) => end(e, true)}
                      onKeyDown={(e) => handleKey(side, e)}
                      className="group flex h-full min-w-0 flex-1 touch-none cursor-grab items-center gap-2.5 rounded-control px-2.5 text-left -outline-offset-2 active:cursor-grabbing"
                    >
                      {/* The panel icon turns into a grip when the title can be dragged. */}
                      <span aria-hidden="true" className="grid size-4 shrink-0 place-items-center text-(--text-faint)">
                        <span className="col-start-1 row-start-1 transition-opacity duration-150 group-hover:opacity-0 group-focus-visible:opacity-0">{pane.icon}</span>
                        <DotsSixVertical weight="bold" className="col-start-1 row-start-1 size-4 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100" />
                      </span>
                      <span className="truncate text-section font-semibold">{pane.title}</span>
                    </button>
                  </h2>
                  {pane.actions}
                </header>
              )}
              <div className="@container flex min-h-0 flex-1 flex-col overflow-auto">{pane.body}</div>
            </PaneBox>
          );
        })}
        {!floating && !drag && (
          <div
            role="separator"
            aria-label="Resize panels"
            aria-orientation="vertical"
            aria-valuemin={Math.round(lo * 100)}
            aria-valuemax={Math.round(hi * 100)}
            aria-valuenow={Math.round(left * 100)}
            tabIndex={0}
            onPointerDown={dividerDown}
            onPointerMove={(e) => resizing && onRatioChange(clamp(local(e).x, lo, hi))}
            onPointerUp={() => setResizing(false)}
            onLostPointerCapture={() => setResizing(false)}
            onDoubleClick={() => onRatioChange(0.5)}
            onKeyDown={dividerKey}
            className="group absolute inset-y-1.5 z-20 flex w-3 -translate-x-1/2 cursor-col-resize touch-none justify-center rounded-full"
            style={{ left: `${left * 100}%` }}
          >
            <span aria-hidden="true" className={cx("my-auto h-10 w-1 rounded-full transition-colors duration-150 group-hover:bg-(--accent) group-focus-visible:bg-(--accent)", resizing ? "bg-(--accent)" : "bg-(--border-strong)")} />
          </div>
        )}
      </div>
      <p role="status" className="sr-only">{message}</p>
    </div>
  );
}
