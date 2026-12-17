import { describe, expect, test } from "bun:test";
import { activeEffectsAt, computeHit, computeTimeline, maxHpOf, targetSlots } from "../shared/mitigation.ts";
import { DEFAULT_MAX_HP } from "../shared/jobs.ts";
import type { Placement, Plan, TimelineEvent } from "../shared/types.ts";
import { CATALOG } from "../data/jobs/index.ts";
import { makePlan, makeTimeline } from "./fixtures.ts";
import { testCatalog } from "./catalog.ts";

// Party (fixtures): 0 PLD, 1 WAR, 2 WHM, 3 SCH, 4 MNK, 5 DRG, 6 BRD, 7 BLM
let nextId = 0;
const place = (slot: number, skillId: string, tSec: number, targetSlot?: number): Placement => ({
  id: `p${nextId++}`, slot, skillId, tSec, ...(targetSlot !== undefined ? { targetSlot } : {}),
});
const planWith = (placements: Placement[], extra: Partial<Plan> = {}) => makePlan({ placements, ...extra });
const ev = (over: Partial<TimelineEvent> = {}): TimelineEvent => ({
  id: "hit", tSec: 100, name: "Hit", kind: "raidwide", damageType: "magical", targets: "party", unmitigatedDamage: 100_000, ...over,
});

describe("targeting", () => {
  const plan = makePlan();
  test("party / tanks / mt / ot / none", () => {
    expect(targetSlots(ev({ targets: "party" }), plan)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(targetSlots(ev({ targets: "tanks" }), plan)).toEqual([0, 1]);
    expect(targetSlots(ev({ targets: "mt" }), plan)).toEqual([0]);
    expect(targetSlots(ev({ targets: "ot" }), plan)).toEqual([1]);
    expect(targetSlots(ev({ targets: "none" }), plan)).toEqual([]);
  });

  test("tanks are found by role, not slot", () => {
    const swapped = makePlan();
    swapped.party[0]!.job = "AST";
    swapped.party[5]!.job = "GNB";
    expect(targetSlots(ev({ targets: "tanks" }), swapped)).toEqual([1, 5]);
  });

  test("default max HP comes from role", () => {
    expect(maxHpOf({ slot: 0, job: "PLD" })).toBe(DEFAULT_MAX_HP.tank);
    expect(maxHpOf({ slot: 0, job: "PLD", maxHp: 123 })).toBe(123);
  });
});

describe("activeEffectsAt", () => {
  test("window is [start, start + duration)", () => {
    const plan = planWith([place(0, "rep", 10)]);
    expect(activeEffectsAt(plan, testCatalog, 9.9, 3)).toHaveLength(0);
    expect(activeEffectsAt(plan, testCatalog, 10, 3)).toHaveLength(1);
    expect(activeEffectsAt(plan, testCatalog, 24.9, 3)).toHaveLength(1);
    expect(activeEffectsAt(plan, testCatalog, 25, 3)).toHaveLength(0);
  });

  test("self effects only cover the caster; target effects cover targetSlot (default self)", () => {
    const plan = planWith([place(0, "wall", 0), place(2, "bubble", 0, 1), place(2, "bubble", 0)]);
    expect(activeEffectsAt(plan, testCatalog, 1, 0).map((a) => a.skill.id)).toEqual(["wall"]);
    expect(activeEffectsAt(plan, testCatalog, 1, 1).map((a) => a.skill.id)).toEqual(["bubble"]);
    expect(activeEffectsAt(plan, testCatalog, 1, 2).map((a) => a.skill.id)).toEqual(["bubble"]);
    expect(activeEffectsAt(plan, testCatalog, 1, 3)).toHaveLength(0);
  });
});

describe("computeHit", () => {
  test("no mitigation: full damage", () => {
    const r = computeHit(ev(), makePlan(), testCatalog);
    expect(r.hasDamage).toBe(true);
    expect(r.targets).toHaveLength(8);
    expect(r.targets[0]).toMatchObject({ unmitigated: 100_000, mitPct: 0, afterMit: 100_000, taken: 100_000, survives: true });
  });

  test("mitigation stacks multiplicatively", () => {
    const plan = planWith([place(0, "rep", 95), place(2, "magic10", 95)]);
    const t = computeHit(ev(), plan, testCatalog).targets[4]!;
    expect(t.mitPct).toBeCloseTo(0.19, 10); // 1 - 0.9 * 0.9
    expect(t.afterMit).toBe(81_000);
    expect(t.mitigations.map((m) => m.skillId).sort()).toEqual(["magic10", "rep"]);
  });

  test("typed mitigation only applies to matching damage", () => {
    const plan = planWith([place(2, "magic10", 95), place(2, "phys10", 95)]);
    expect(computeHit(ev({ damageType: "magical" }), plan, testCatalog).targets[0]!.afterMit).toBe(90_000);
    expect(computeHit(ev({ damageType: "physical" }), plan, testCatalog).targets[0]!.afterMit).toBe(90_000);
    expect(computeHit(ev({ damageType: "darkness" }), plan, testCatalog).targets[0]!.afterMit).toBe(100_000);
    expect(computeHit(ev({ damageType: undefined }), plan, testCatalog).targets[0]!.afterMit).toBe(100_000);
  });

  test("multi-hit multiplies damage", () => {
    const t = computeHit(ev({ hits: 3 }), makePlan(), testCatalog).targets[0]!;
    expect(t.unmitigated).toBe(300_000);
  });

  test("shields absorb after mitigation; hpOf caster uses caster max HP", () => {
    // Veil: 10% of PLD (slot 0) max HP = 30,000 on everyone.
    const plan = planWith([place(0, "veil", 90)]);
    const t = computeHit(ev(), plan, testCatalog).targets[7]!;
    expect(t.shieldAbsorbed).toBe(30_000);
    expect(t.taken).toBe(70_000);
  });

  test("potency shields use shieldPotencyToHp", () => {
    const plan = planWith([place(2, "bubble", 95, 4)], { settings: { prepullSec: 10, shieldPotencyToHp: 40 } });
    const t = computeHit(ev(), plan, testCatalog).targets[4]!;
    expect(t.shields[0]).toMatchObject({ available: 20_000, absorbed: 20_000 });
    expect(t.taken).toBe(80_000);
  });

  test("shield larger than the hit: takes 0, rest stays", () => {
    const plan = planWith([place(0, "veil", 90)]);
    const t = computeHit(ev({ unmitigatedDamage: 10_000 }), plan, testCatalog).targets[3]!;
    expect(t.taken).toBe(0);
    expect(t.shields[0]).toMatchObject({ available: 30_000, absorbed: 10_000 });
  });

  test("max HP buffs raise effective HP and survival threshold", () => {
    const plan = planWith([place(0, "hpup", 95)]);
    const t = computeHit(ev({ unmitigatedDamage: 320_000, targets: "mt" }), plan, testCatalog).targets[0]!;
    expect(t.effectiveMaxHp).toBe(360_000);
    expect(t.survives).toBe(true);
    const without = computeHit(ev({ unmitigatedDamage: 320_000, targets: "mt" }), makePlan(), testCatalog).targets[0]!;
    expect(without.survives).toBe(false);
  });

  test("invuln negates damage", () => {
    const plan = planWith([place(0, "invuln", 95)]);
    const t = computeHit(ev({ unmitigatedDamage: 9_999_999, targets: "mt" }), plan, testCatalog).targets[0]!;
    expect(t).toMatchObject({ invuln: true, taken: 0, survives: true });
  });

  test("worst is the target with least HP left", () => {
    const plan = planWith([place(0, "wall", 95)]);
    const r = computeHit(ev(), plan, testCatalog);
    expect(r.worst?.slot).toBe(7); // BLM: lowest default HP, no wall
  });

  test("events without damage or targets", () => {
    expect(computeHit(ev({ unmitigatedDamage: undefined }), makePlan(), testCatalog).hasDamage).toBe(false);
    expect(computeHit(ev({ targets: "none" }), makePlan(), testCatalog).hasDamage).toBe(false);
  });
});

describe("computeTimeline", () => {
  test("shields deplete across events within their duration", () => {
    const timeline = makeTimeline({
      events: [ev({ id: "a", tSec: 10, unmitigatedDamage: 20_000 }), ev({ id: "b", tSec: 20, unmitigatedDamage: 20_000 })],
    });
    const plan = planWith([place(0, "veil", 5)]); // 30k shield
    const [a, b] = computeTimeline(timeline, plan, testCatalog);
    expect(a!.targets[3]).toMatchObject({ taken: 0, shieldAbsorbed: 20_000 });
    expect(b!.targets[3]).toMatchObject({ taken: 10_000, shieldAbsorbed: 10_000 });
  });

  test("a recast shield is a fresh instance", () => {
    const timeline = makeTimeline({
      events: [ev({ id: "a", tSec: 10, unmitigatedDamage: 30_000 }), ev({ id: "b", tSec: 200, unmitigatedDamage: 30_000 })],
    });
    const plan = planWith([place(0, "veil", 5), place(0, "veil", 195)]);
    const results = computeTimeline(timeline, plan, testCatalog);
    expect(results.map((r) => r.targets[3]!.taken)).toEqual([0, 0]);
  });
});

describe("with real job data", () => {
  test("Reprisal + Addle on a magical raidwide = ×0.81", () => {
    const plan = planWith([place(0, "reprisal", 95), place(7, "addle", 95)]);
    expect(computeHit(ev(), plan, CATALOG).targets[2]!.afterMit).toBe(81_000);
  });

  test("Feint is 10% physical / 5% magical", () => {
    const plan = planWith([place(4, "feint", 95)]);
    expect(computeHit(ev({ damageType: "physical" }), plan, CATALOG).targets[0]!.afterMit).toBe(90_000);
    expect(computeHit(ev({ damageType: "magical" }), plan, CATALOG).targets[0]!.afterMit).toBe(95_000);
  });
});
