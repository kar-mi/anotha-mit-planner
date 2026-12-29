/**
 * Plan <-> compact URL-safe string, for share links (`#p=<code>`).
 *
 * code = base64url(deflate-raw(JSON(CompactPlan)))
 *
 * The compact form drops placement ids (regenerated on decode), stores the party
 * as a job list, and stores times in tenths of a second. Format 2 groups
 * placements by (slot, skill, target) and delta-encodes their times, which
 * compresses much better for busy plans (GCD shields). Format 1 links still
 * decode. It uses only web-standard APIs (CompressionStream, btoa), so it runs
 * in the browser and in Bun.
 */
import * as z from "zod/mini";
import { JobSchema, LIGHT_PARTY_SIZE, PARTY_SIZE, PLAN_VERSION, PlanSchema } from "./schema.ts";
import type { Plan, PlanSettings } from "./types.ts";

/** Version of the compact share format written (independent of PLAN_VERSION). */
export const SHARE_FORMAT = 2;
/** Refuse to inflate more than this, so a crafted link can't exhaust memory. */
const MAX_INFLATED_BYTES = 512 * 1024;
/** Above this many characters some chat apps / browsers truncate links. */
export const LONG_URL_CHARS = 8000;

const slot = z.int().check(z.gte(0), z.lte(PARTY_SIZE - 1));
const common = {
  t: z.string(),
  n: z.optional(z.string()),
  /** job per slot (4 or 8; PlanSchema checks the exact size) */
  j: z.array(JobSchema).check(z.minLength(LIGHT_PARTY_SIZE), z.maxLength(PARTY_SIZE)),
  /** maxHp per slot, 0 = default estimate */
  h: z.optional(z.array(z.int().check(z.gte(0))).check(z.minLength(LIGHT_PARTY_SIZE), z.maxLength(PARTY_SIZE))),
};

const CompactV1Schema = z.object({
  v: z.literal(1),
  ...common,
  /** [prepullSec, shieldPotencyToHp] */
  s: z.tuple([z.number(), z.number()]),
  /** [slot, skillId, tenths of a second, targetSlot?] */
  p: z.array(z.union([z.tuple([slot, z.string(), z.int()]), z.tuple([slot, z.string(), z.int(), slot])])),
});

const CompactV2Schema = z.object({
  v: z.literal(2),
  ...common,
  /** [prepullSec, shieldPotencyToHp (0 = fight default), tankPotencyToHp (0 = fight default)] */
  s: z.tuple([z.number(), z.number(), z.number()]),
  /** [slot, skillId, [first time, then deltas, in tenths of a second], targetSlot?] */
  p: z.array(
    z.union([
      z.tuple([slot, z.string(), z.array(z.int()).check(z.minLength(1))]),
      z.tuple([slot, z.string(), z.array(z.int()).check(z.minLength(1)), slot]),
    ]),
  ),
});

const CompactSchema = z.union([CompactV1Schema, CompactV2Schema]);
type CompactV2 = z.infer<typeof CompactV2Schema>;
type Compact = z.infer<typeof CompactSchema>;

export class ShareError extends Error {
  override name = "ShareError";
}

function toCompact(plan: Plan): CompactV2 {
  const party = [...plan.party].sort((a, b) => a.slot - b.slot);
  const groups = new Map<string, { slot: number; skillId: string; target?: number; times: number[] }>();
  for (const p of plan.placements) {
    const key = `${p.slot}|${p.skillId}|${p.targetSlot ?? ""}`;
    const g = groups.get(key) ?? { slot: p.slot, skillId: p.skillId, target: p.targetSlot, times: [] };
    g.times.push(Math.round(p.tSec * 10));
    groups.set(key, g);
  }
  const c: CompactV2 = {
    v: 2,
    t: plan.timelineId,
    j: party.map((m) => m.job),
    s: [plan.settings.prepullSec, plan.settings.shieldPotencyToHp ?? 0, plan.settings.tankPotencyToHp ?? 0],
    p: [...groups.values()]
      .sort((a, b) => a.slot - b.slot || a.skillId.localeCompare(b.skillId) || (a.target ?? -1) - (b.target ?? -1))
      .map((g) => {
        const sorted = g.times.sort((a, b) => a - b);
        const deltas = sorted.map((t, i) => (i === 0 ? t : t - sorted[i - 1]!));
        return g.target === undefined ? [g.slot, g.skillId, deltas] : [g.slot, g.skillId, deltas, g.target];
      }),
  };
  if (plan.name) c.n = plan.name;
  if (party.some((m) => m.maxHp !== undefined)) c.h = party.map((m) => m.maxHp ?? 0);
  return c;
}

function fromCompact(c: Compact): Plan {
  const placements: { slot: number; skillId: string; t10: number; target?: number }[] =
    c.v === 1
      ? c.p.map(([s, skillId, t10, target]) => ({ slot: s, skillId, t10, target }))
      : c.p.flatMap(([s, skillId, deltas, target]) => {
          let t = 0;
          return deltas.map((d, i) => {
            t = i === 0 ? d : t + d;
            return { slot: s, skillId, t10: t, target };
          });
        });
  const [prepullSec, potency, tankPotency] = c.v === 1 ? [c.s[0], c.s[1], 0] : c.s;
  const settings: PlanSettings = { prepullSec };
  if (potency) settings.shieldPotencyToHp = potency;
  if (tankPotency) settings.tankPotencyToHp = tankPotency;
  return PlanSchema.parse({
    version: PLAN_VERSION,
    timelineId: c.t,
    ...(c.n ? { name: c.n } : {}),
    party: c.j.map((job, s) => {
      const hp = c.h?.[s];
      return hp ? { slot: s, job, maxHp: hp } : { slot: s, job };
    }),
    placements: placements.map((p, i) => ({
      id: `s${i}`,
      slot: p.slot,
      skillId: p.skillId,
      tSec: p.t10 / 10,
      ...(p.target === undefined ? {} : { targetSlot: p.target }),
    })),
    settings,
  });
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, limit = Infinity): Promise<Uint8Array> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(stream).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      throw new ShareError("Share code is too large");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(code: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(code)) throw new ShareError("Share code contains invalid characters");
  const b64 = code.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (code.length % 4)) % 4);
  let bin: string;
  try {
    bin = atob(b64);
  } catch {
    throw new ShareError("Share code is not valid base64");
  }
  return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
}

export async function encodePlan(plan: Plan): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(toCompact(plan)));
  return toBase64Url(await pipe(json, new CompressionStream("deflate-raw")));
}

/** Decode a share code. Throws ShareError if it is corrupt or not a valid plan. */
export async function decodePlan(code: string): Promise<Plan> {
  if (!code) throw new ShareError("Share code is empty");
  let json: unknown;
  try {
    const bytes = await pipe(fromBase64Url(code), new DecompressionStream("deflate-raw"), MAX_INFLATED_BYTES);
    json = JSON.parse(new TextDecoder().decode(bytes));
  } catch (err) {
    if (err instanceof ShareError) throw err;
    throw new ShareError("Share code is corrupt (it may have been cut off)");
  }
  const compact = CompactSchema.safeParse(json);
  if (!compact.success) throw new ShareError("Share code is not a plan from this planner, or from a newer version");
  try {
    return fromCompact(compact.data);
  } catch {
    throw new ShareError("Share code contains an invalid plan");
  }
}
