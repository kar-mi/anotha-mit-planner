/** Small helpers for aggregating events over many logs. */
export function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/** Linear-interpolated quantile, q in [0, 1]. */
export function quantile(values: number[], q: number): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const lo = sorted[Math.floor(pos)]!;
  return lo + (sorted[Math.ceil(pos)]! - lo) * (pos % 1);
}
export const median = (values: number[]) => quantile(values, 0.5);

export function distribution(values: number[]): Record<number, number> {
  const dist: Record<number, number> = {};
  for (const v of values) dist[v] = (dist[v] ?? 0) + 1;
  return dist;
}

/** Most common value; the smallest one on a tie. 0 when empty. */
export function mode(values: number[]): number {
  let best = 0;
  let bestCount = 0;
  for (const [value, count] of Object.entries(distribution(values))) {
    if (count > bestCount) [best, bestCount] = [Number(value), count];
  }
  return best;
}

/** Split time-sorted samples wherever consecutive ones are more than `gapSec` apart. */
export function timeClusters<T extends { tRel: number }>(sorted: T[], gapSec: number): T[][] {
  const clusters: T[][] = [];
  for (const s of sorted) {
    const current = clusters.at(-1);
    if (current && s.tRel - current.at(-1)!.tRel <= gapSec) current.push(s);
    else clusters.push([s]);
  }
  return clusters;
}

export const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits;

/** Map with at most `size` calls in flight. */
export async function mapPool<T, U>(items: T[], size: number, fn: (item: T) => Promise<U>): Promise<U[]> {
  const out: U[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  }));
  return out;
}
