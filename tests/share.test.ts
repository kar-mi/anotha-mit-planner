import { describe, expect, test } from "bun:test";
import { decodePlan, encodePlan, LONG_URL_CHARS, ShareError } from "../shared/share.ts";
import { CATALOG } from "../data/jobs/index.ts";
import { makePlan } from "./fixtures.ts";
import type { Placement } from "../shared/types.ts";

/** Placement ids aren't part of the share format. */
const withoutIds = (ps: Placement[]) =>
  ps.map(({ id: _id, ...rest }) => rest).sort((a, b) => a.tSec - b.tSec || a.slot - b.slot);

describe("share codes", () => {
  test("round-trips a plan (except placement ids)", async () => {
    const plan = makePlan({
      name: "Prog — week 1 ✨",
      party: makePlan().party.map((m) => (m.slot === 0 ? { ...m, maxHp: 312000 } : m)),
      placements: [
        { id: "x1", slot: 0, skillId: "reprisal", tSec: 12.3 },
        { id: "x2", slot: 0, skillId: "intervention", tSec: -4.5, targetSlot: 1 },
        { id: "x3", slot: 3, skillId: "expedient", tSec: 60 },
      ],
      settings: { prepullSec: 15, shieldPotencyToHp: 47.5 },
    });
    const code = await encodePlan(plan);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    const back = await decodePlan(code);
    expect({ ...back, placements: withoutIds(back.placements) }).toEqual({ ...plan, placements: withoutIds(plan.placements) });
    expect(new Set(back.placements.map((p) => p.id)).size).toBe(3);
  });

  test("a busy 100-skill plan stays well under the long-link threshold", async () => {
    const party = makePlan().party;
    const placements: Placement[] = [];
    for (let i = 0; i < 100; i++) {
      const member = party[i % 8]!;
      const skills = CATALOG.forJob(member.job);
      const skill = skills[Math.floor(i / 8) % skills.length]!;
      placements.push({ id: `p${i}`, slot: member.slot, skillId: skill.id, tSec: Math.round(i * 13.7 * 10) / 10 });
    }
    const code = await encodePlan(makePlan({ placements }));
    expect(code.length).toBeLessThan(2500);
    expect(code.length).toBeLessThan(LONG_URL_CHARS);
  });

  test("rejects garbage, truncated and foreign codes with ShareError", async () => {
    const code = await encodePlan(makePlan({ placements: [{ id: "a", slot: 0, skillId: "reprisal", tSec: 1 }] }));
    for (const bad of ["", "!!!", "abc", code.slice(0, code.length / 2)]) {
      await expect(decodePlan(bad)).rejects.toBeInstanceOf(ShareError);
    }
    // valid deflate, wrong content
    const foreign = await encodePlanJson({ hello: "world" });
    await expect(decodePlan(foreign)).rejects.toBeInstanceOf(ShareError);
  });

  test("refuses to inflate oversized payloads", async () => {
    const big = await encodePlanJson({ junk: "a".repeat(2_000_000) });
    expect(big.length).toBeLessThan(10_000); // compresses well...
    await expect(decodePlan(big)).rejects.toThrow("too large"); // ...but is refused
  });
});

async function encodePlanJson(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const out = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  let bin = "";
  for (const b of out) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
