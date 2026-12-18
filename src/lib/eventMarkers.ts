import type { HitResult } from "../../shared/mitigation.ts";
import type { TimelineEvent } from "../../shared/types.ts";

/**
 * 1-based reference numbers for the events that deal damage, in timeline order.
 * The timeline's boss markers and the damage table's "#" column both use these, so they always agree.
 */
export function damageEventNumbers(results: ReadonlyMap<string, HitResult>): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of results.values()) if (r.hasDamage) out.set(r.event.id, out.size + 1);
  return out;
}

export interface MarkerLayout {
  event: TimelineEvent;
  n: number;
  x: number;
  row: number;
  /** Full name fits beside the marker without running into the next one on its row. */
  showName: boolean;
}

export const MARKER_SIZE = 18;
export const MARKER_ROWS = 2;
const GAP = 3;
/** Rough caption-size character width, used to decide whether a name fits untruncated. */
const CHAR_W = 6.5;

/**
 * Place markers (centred on `x`) in up to MARKER_ROWS rows so they don't overlap where possible.
 * Each marker takes the first row whose previous marker ends before it; if none does, the row that frees up first.
 */
export function layoutMarkers(items: readonly { event: TimelineEvent; n: number; x: number }[]): MarkerLayout[] {
  const half = MARKER_SIZE / 2;
  const rowEnd = Array<number>(MARKER_ROWS).fill(-Infinity);
  const placed: MarkerLayout[] = items.map(({ event, n, x }) => {
    let row = rowEnd.findIndex((end) => x - half >= end + GAP);
    if (row < 0) row = rowEnd.indexOf(Math.min(...rowEnd));
    rowEnd[row] = x + half;
    return { event, n, x, row, showName: false };
  });
  // Second pass: show a name only when the whole name fits before the next marker on the same row.
  const nextX = Array<number>(MARKER_ROWS).fill(Infinity);
  for (let i = placed.length - 1; i >= 0; i--) {
    const m = placed[i]!;
    const nameEnd = m.x + half + GAP + m.event.name.length * CHAR_W;
    m.showName = nameEnd <= nextX[m.row]! - half - GAP;
    nextX[m.row] = m.x;
  }
  return placed;
}
