/**
 * Plan <-> compact URL-safe string, for share links (`#p=<code>`).
 *
 * code = base64url(deflate-raw(JSON(CompactPlan)))
 *
 * The compact form drops placement ids (regenerated on decode), stores the party
 * as a job list, and stores times in tenths of a second. It uses only web-standard
 * APIs (CompressionStream, btoa), so it runs in the browser and in Bun.
 */
import * as z from "zod/mini";
import { JobSchema, PARTY_SIZE, PLAN_VERSION, PlanSchema } from "./schema.ts";
import type { Plan } from "./types.ts";

/** Version of the compact share format (independent of PLAN_VERSION). */
export const SHARE_FORMAT = 1;
/** Refuse to inflate more than this, so a crafted link can't exhaust memory. */
const MAX_INFLATED_BYTES = 512 * 1024;
/** Above this many characters some chat apps / browsers truncate links. */
export const LONG_URL_CHARS = 8000;

const slot = z.int().check(z.gte(0), z.lte(PARTY_SIZE - 1));

const CompactSchema = z.object({
  v: z.literal(SHARE_FORMAT),
  t: z.string(),
  n: z.optional(z.string()),
  /** job per slot */
  j: z.array(JobSchema).check(z.length(PARTY_SIZE)),
  /** maxHp per slot, 0 = default estimate */
  h: z.optional(z.array(z.int().check(z.gte(0))).check(z.length(PARTY_SIZE))),
  /** [prepullSec, shieldPotencyToHp] */
  s: z.tuple([z.number(), z.number()]),
  /** [slot, skillId, tenths of a second, targetSlot?] */
  p: z.array(z.union([z.tuple([slot, z.string(), z.int()]), z.tuple([slot, z.string(), z.int(), slot])])),
});
type Compact = z.infer<typeof CompactSchema>;

export class ShareError extends Error {
  override name = "ShareError";
}

function toCompact(plan: Plan): Compact {
  const party = [...plan.party].sort((a, b) => a.slot - b.slot);
  const c: Compact = {
    v: SHARE_FORMAT,
    t: plan.timelineId,
    j: party.map((m) => m.job),
    s: [plan.settings.prepullSec, plan.settings.shieldPotencyToHp],
    p: [...plan.placements]
      .sort((a, b) => a.tSec - b.tSec || a.slot - b.slot)
      .map((p) => {
        const t10 = Math.round(p.tSec * 10);
        return p.targetSlot === undefined ? [p.slot, p.skillId, t10] : [p.slot, p.skillId, t10, p.targetSlot];
      }),
  };
  if (plan.name) c.n = plan.name;
  if (party.some((m) => m.maxHp !== undefined)) c.h = party.map((m) => m.maxHp ?? 0);
  return c;
}

function fromCompact(c: Compact): Plan {
  return PlanSchema.parse({
    version: PLAN_VERSION,
    timelineId: c.t,
    ...(c.n ? { name: c.n } : {}),
    party: c.j.map((job, s) => {
      const hp = c.h?.[s];
      return hp ? { slot: s, job, maxHp: hp } : { slot: s, job };
    }),
    placements: c.p.map(([s, skillId, t10, target], i) => ({
      id: `s${i}`,
      slot: s,
      skillId,
      tSec: t10 / 10,
      ...(target === undefined ? {} : { targetSlot: target }),
    })),
    settings: { prepullSec: c.s[0], shieldPotencyToHp: c.s[1] },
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
