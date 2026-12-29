import { describe, expect, test } from "bun:test";
import { decodePlan, encodePlan, LONG_URL_CHARS, ShareError } from "../shared/share.ts";
import { CATALOG } from "../data/jobs/index.ts";
import { makePlan } from "./fixtures.ts";
import type { Placement } from "../shared/types.ts";

/** Placement ids aren't part of the share format. */
const withoutIds = (ps: Placement[]) =>
  ps.map(({ id: _id, ...rest }) => rest).sort((a, b) => a.tSec - b.tSec || a.slot - b.slot || a.skillId.localeCompare(b.skillId));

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
      settings: { prepullSec: 15, shieldPotencyToHp: 47.5, tankPotencyToHp: 30 },
    });
    const code = await encodePlan(plan);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    const back = await decodePlan(code);
    expect({ ...back, placements: withoutIds(back.placements) }).toEqual({ ...plan, placements: withoutIds(plan.placements) });
    expect(new Set(back.placements.map((p) => p.id)).size).toBe(3);
  });

  test("round-trips a 4-player plan", async () => {
    const plan = makePlan({ party: makePlan().party.slice(0, 4), placements: [{ id: "x", slot: 0, skillId: "intervention", tSec: 5, targetSlot: 3 }] });
    const back = await decodePlan(await encodePlan(plan));
    expect({ ...back, placements: withoutIds(back.placements) }).toEqual({ ...plan, placements: withoutIds(plan.placements) });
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

  test("omitted potency overrides round-trip as omitted (fight default)", async () => {
    const plan = makePlan({ settings: { prepullSec: 10 } });
    expect((await decodePlan(await encodePlan(plan))).settings).toEqual({ prepullSec: 10 });
  });

  test("decodes format 1 links", async () => {
    const v1 = {
      v: 1, t: "test-fight", j: makePlan().party.map((m) => m.job), s: [12, 55],
      p: [[0, "reprisal", 123], [0, "intervention", -45, 1], [0, "reprisal", 900]],
    };
    const plan = await decodePlan(await encodePlanJson(v1));
    expect(plan.settings).toEqual({ prepullSec: 12, shieldPotencyToHp: 55 });
    expect(withoutIds(plan.placements)).toEqual([
      { slot: 0, skillId: "intervention", tSec: -4.5, targetSlot: 1 },
      { slot: 0, skillId: "reprisal", tSec: 12.3 },
      { slot: 0, skillId: "reprisal", tSec: 90 },
    ]);
  });

  test("a GCD-heavy 400-skill plan stays under the long-link threshold", async () => {
    const plan = makePlan();
    plan.party[3] = { slot: 3, job: "SCH" };
    const placements: Placement[] = [];
    // 300 Adloquiums/Concitations every ~2.5s plus 100 oGCDs spread over the party.
    for (let i = 0; i < 300; i++) {
      placements.push({ id: `g${i}`, slot: 3, skillId: i % 2 ? "adloquium" : "concitation", tSec: Math.round(i * 2.6 * 10) / 10, ...(i % 2 ? { targetSlot: i % 8 } : {}) });
    }
    for (let i = 0; i < 100; i++) {
      const member = plan.party[i % 8]!;
      const skills = CATALOG.forJob(member.job).filter((s) => !s.gcd);
      placements.push({ id: `o${i}`, slot: member.slot, skillId: skills[Math.floor(i / 8) % skills.length]!.id, tSec: Math.round(i * 7.3 * 10) / 10 });
    }
    const code = await encodePlan({ ...plan, placements });
    expect(code.length).toBeLessThan(LONG_URL_CHARS);
    const back = await decodePlan(code);
    expect(withoutIds(back.placements)).toEqual(withoutIds(placements));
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
