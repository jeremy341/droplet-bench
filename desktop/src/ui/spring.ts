/*
 * Damped spring for layout motion. Written for Droplet Bench; no animation library.
 * Only positions are animated; the caller decides what they drive (transform/size of panels).
 * Reduced motion snaps to the target at once.
 */
import { useEffect, useRef, useState } from "react";

export interface SpringConfig {
  stiffness: number;
  damping: number;
  mass: number;
}

export interface SpringState {
  position: number;
  velocity: number;
}

/** Default for docking panels: quick, slightly soft, no overshoot visible at panel sizes. */
export const DOCK_SPRING: SpringConfig = { stiffness: 300, damping: 28, mass: 0.85 };

/** One semi-implicit Euler step. Stable for the 1/120 s substeps used by the hook. */
export function springStep(s: SpringState, target: number, dt: number, c: SpringConfig): SpringState {
  const force = -c.stiffness * (s.position - target) - c.damping * s.velocity;
  const velocity = s.velocity + (force / c.mass) * dt;
  return { position: s.position + velocity * dt, velocity };
}

export function springSettled(s: SpringState, target: number, epsilon = 0.0005): boolean {
  return Math.abs(s.position - target) < epsilon && Math.abs(s.velocity) < epsilon;
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Animates a vector of values toward `targets` with one shared frame loop.
 * `instant` snaps without animating (used when a value must not move, e.g. a hidden preview).
 */
export function useSpringVector(targets: readonly number[], config: SpringConfig = DOCK_SPRING, instant = false): number[] {
  const [values, setValues] = useState<number[]>(() => targets.slice());
  const states = useRef<SpringState[]>(targets.map((t) => ({ position: t, velocity: 0 })));
  const goal = useRef<number[]>(targets.slice());
  const configRef = useRef(config);
  configRef.current = config;
  const frame = useRef(0);
  const last = useRef(0);
  const key = targets.map((t) => t.toFixed(5)).join(",");

  // One loop per hook. A new target only moves the goal: restarting the loop on every change would
  // reset its clock, and a panel following the pointer would stall.
  useEffect(() => {
    goal.current = targets.slice();
    states.current = targets.map((t, i) => states.current[i] ?? { position: t, velocity: 0 });

    if (instant || prefersReducedMotion()) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      states.current = targets.map((t) => ({ position: t, velocity: 0 }));
      setValues(targets.slice());
      return;
    }
    if (frame.current) return;

    last.current = performance.now();
    const tick = (now: number) => {
      // A frame can be stamped before the event that started the loop, hence the lower bound.
      const elapsed = Math.max(0, Math.min(0.05, (now - last.current) / 1000));
      last.current = Math.max(now, last.current);
      const next = states.current.map((s, i) => {
        let cur = s;
        let t = elapsed;
        while (t > 0) {
          const h = Math.min(1 / 120, t);
          cur = springStep(cur, goal.current[i], h, configRef.current);
          t -= h;
        }
        return cur;
      });
      states.current = next;
      if (next.every((s, i) => springSettled(s, goal.current[i]))) {
        states.current = goal.current.map((g) => ({ position: g, velocity: 0 }));
        setValues(goal.current.slice());
        frame.current = 0;
        return;
      }
      setValues(next.map((s) => s.position));
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    // `key` stands in for `targets`, which is a new array on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, instant]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    [],
  );

  return values;
}
