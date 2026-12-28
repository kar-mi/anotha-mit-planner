/** Shared geometry for the timeline. Track x=0 is t = -prepullSec. */
export const LABEL_W = 112;
export const ROW_H = 22;
export const LANE_PAD = 4;
export const EVENT_LANE_H = 40;

export const timeToX = (t: number, prepullSec: number, pxPerSec: number) => (t + prepullSec) * pxPerSec;
export const xToTime = (x: number, prepullSec: number, pxPerSec: number) => x / pxPerSec - prepullSec;

/** Round to 0.1s (the finest timing the planner stores). */
export const snap = (t: number) => Math.round(t * 10) / 10;

/** Grid / snap resolution for a zoom level: the finest step whose lines are at least ~6px apart. */
export function gridStep(pxPerSec: number): number {
  return [0.5, 1, 2, 5].find((s) => s * pxPerSec >= 6) ?? 5;
}

/** Snap `t` to the nearest multiple of `step` (or below it with `mode: "floor"`). */
export function snapTo(t: number, step: number, mode: "round" | "floor" = "round"): number {
  const n = mode === "floor" ? Math.floor(t / step + 1e-9) : Math.round(t / step);
  return snap(n * step);
}

/** Width in px of a span starting at `from`, cut off at the end of the fight. 0 if it starts at or after the end. */
export function clippedWidth(from: number, to: number, endSec: number, pxPerSec: number): number {
  return Math.max(0, Math.min(to, endSec) - from) * pxPerSec;
}

export interface PhaseSpan {
  name: string;
  startSec: number;
  endSec: number;
}

/** Each phase with its end (the next phase's start, or the end of the timeline). Phases starting at or after the end are skipped. */
export function phaseSpans(phases: readonly { name: string; startSec: number }[] | undefined, durationSec: number): PhaseSpan[] {
  const inside = (phases ?? []).filter((p) => p.startSec < durationSec);
  return inside.map((p, i) => ({ ...p, endSec: inside[i + 1]?.startSec ?? durationSec }));
}

/** Pick a tick step so labels are at least ~70px apart. */
export function tickStep(pxPerSec: number): number {
  return [5, 10, 15, 30, 60, 120].find((s) => s * pxPerSec >= 70) ?? 120;
}
