/** Shared geometry for the timeline. Track x=0 is t = -prepullSec. */
export const LABEL_W = 112;
export const ROW_H = 22;
export const LANE_PAD = 4;
export const EVENT_LANE_H = 40;

export const timeToX = (t: number, prepullSec: number, pxPerSec: number) => (t + prepullSec) * pxPerSec;
export const xToTime = (x: number, prepullSec: number, pxPerSec: number) => x / pxPerSec - prepullSec;

/** Snap to 0.1s. */
export const snap = (t: number) => Math.round(t * 10) / 10;

/** Pick a tick step so labels are at least ~70px apart. */
export function tickStep(pxPerSec: number): number {
  return [5, 10, 15, 30, 60, 120].find((s) => s * pxPerSec >= 70) ?? 120;
}
