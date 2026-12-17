/**
 * Minimal XIVAPI v2 client for the skill audit and icon scripts.
 * https://v2.xivapi.com/api/docs — game data (Action sheet + tooltip text).
 */
import * as z from "zod/mini";

export const XIVAPI = "https://v2.xivapi.com/api";
export const SNAPSHOT_PATH = `${import.meta.dir}/../../data/jobs/_source/actions.json`;

/** One Action row, reduced to what the audit needs. */
export const ActionSnapshotSchema = z.object({
  name: z.string(),
  level: z.int(),
  recastSec: z.number(),
  /** From the tooltip's "Maximum Charges: N" (the sheet's MaxCharges is the pre-trait value). */
  charges: z.int(),
  /** Game icon path, high-res variant (ui/icon/…_hr1.tex). */
  icon: z.string(),
  description: z.string(),
});
export type ActionSnapshot = z.infer<typeof ActionSnapshotSchema>;

export const SnapshotSchema = z.object({
  fetchedAt: z.string(),
  /** XIVAPI game-data version the snapshot came from. */
  gameVersion: z.string(),
  actions: z.record(z.string(), ActionSnapshotSchema),
});
export type Snapshot = z.infer<typeof SnapshotSchema>;

const RowSchema = z.object({
  version: z.string(),
  row_id: z.int(),
  fields: z.object({
    Name: z.string(),
    ClassJobLevel: z.int(),
    Recast100ms: z.int(),
    MaxCharges: z.int(),
    Icon: z.object({ path_hr1: z.string() }),
  }),
  transient: z.optional(z.object({ Description: z.optional(z.string()) })),
});

export async function fetchAction(id: number): Promise<{ version: string; action: ActionSnapshot }> {
  const url = `${XIVAPI}/sheet/Action/${id}?fields=Name,ClassJobLevel,Recast100ms,MaxCharges,Icon&transient=Description`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Action ${id}: HTTP ${res.status}`);
  const row = RowSchema.parse(await res.json());
  const description = (row.transient?.Description ?? "").replace(/\r/g, "");
  const charges = Number(description.match(/Maximum Charges:\s*(\d+)/)?.[1] ?? Math.max(1, row.fields.MaxCharges));
  return {
    version: row.version,
    action: {
      name: row.fields.Name,
      level: row.fields.ClassJobLevel,
      recastSec: row.fields.Recast100ms / 10,
      charges,
      icon: row.fields.Icon.path_hr1,
      description,
    },
  };
}

export async function readSnapshot(): Promise<Snapshot> {
  const file = Bun.file(SNAPSHOT_PATH);
  if (!(await file.exists())) throw new Error("No snapshot yet: run `bun run fetch-actions` first.");
  return SnapshotSchema.parse(await file.json());
}

/** Run `fn` over `items` with at most `limit` in flight (be polite to XIVAPI). */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]!);
      }
    }),
  );
  return out;
}
