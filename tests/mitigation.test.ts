import { describe, expect, test } from "bun:test";
import { activeEffectsAt, computeHit, computeTimeline, maxHpOf, targetSlots } from "../shared/mitigation.ts";
import { DEFAULT_MAX_HP, DEFAULT_POTENCY_TO_HP, JOB_ROLE, resolveGear } from "../shared/jobs.ts";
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

  test("timeline defaults override the global role HP; the member's own value wins", () => {
    const gear = resolveGear(undefined, { maxHp: { tank: 400_000 } });
    expect(maxHpOf({ slot: 0, job: "PLD" }, gear)).toBe(400_000);
    expect(maxHpOf({ slot: 2, job: "WHM" }, gear)).toBe(DEFAULT_MAX_HP.healer);
    expect(maxHpOf({ slot: 0, job: "PLD", maxHp: 123 }, gear)).toBe(123);
  });

  test("potency conversion: plan override > timeline default > global", () => {
    expect(resolveGear({}, undefined).shieldPotencyToHp).toBe(DEFAULT_POTENCY_TO_HP.healer);
    expect(resolveGear({}, { shieldPotencyToHp: 70 }).shieldPotencyToHp).toBe(70);
    expect(resolveGear({ shieldPotencyToHp: 42 }, { shieldPotencyToHp: 70 }).shieldPotencyToHp).toBe(42);
    expect(resolveGear({}, { tankPotencyToHp: 33 }).tankPotencyToHp).toBe(33);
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
    expect(r.targets[7]).toMatchObject({ unmitigated: 100_000, mitPct: 0, afterMit: 100_000, taken: 100_000, survives: true });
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
    expect(computeHit(ev({ damageType: "magical" }), plan, testCatalog).targets[7]!.afterMit).toBe(90_000);
    expect(computeHit(ev({ damageType: "physical" }), plan, testCatalog).targets[7]!.afterMit).toBe(90_000);
    expect(computeHit(ev({ damageType: "darkness" }), plan, testCatalog).targets[7]!.afterMit).toBe(100_000);
    expect(computeHit(ev({ damageType: undefined }), plan, testCatalog).targets[7]!.afterMit).toBe(100_000);
  });

  test("multi-hit multiplies damage", () => {
    const t = computeHit(ev({ hits: 3 }), makePlan(), testCatalog).targets[0]!;
    expect(t.unmitigated).toBe(300_000);
  });

  test("shields absorb after mitigation; hpOf caster uses caster max HP", () => {
    // Veil: 10% of PLD (slot 0) max HP on everyone.
    const plan = planWith([place(0, "veil", 90)]);
    plan.party[0]!.maxHp = 300_000;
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

  test("tank potency shields use tankPotencyToHp", () => {
    const plan = planWith([place(0, "tank-shield", 95)]); // fixtures: tankPotencyToHp 25
    expect(computeHit(ev({ targets: "mt" }), plan, testCatalog).targets[0]!.shields[0]).toMatchObject({ available: 2_500 });
  });

  test("shield larger than the hit: takes 0, rest stays", () => {
    const plan = planWith([place(0, "veil", 90)]);
    plan.party[0]!.maxHp = 300_000;
    const t = computeHit(ev({ unmitigatedDamage: 10_000 }), plan, testCatalog).targets[3]!;
    expect(t.taken).toBe(0);
    expect(t.shields[0]).toMatchObject({ available: 30_000, absorbed: 10_000 });
  });

  test("max HP buffs raise effective HP and survival threshold", () => {
    const plan = planWith([place(0, "hpup", 95)]);
    plan.party[0]!.maxHp = 300_000;
    // 320k: survives on 360k, not on 300k.
    const t = computeHit(ev({ unmitigatedDamage: 320_000, targets: "mt" }), plan, testCatalog).targets[0]!;
    expect(t.effectiveMaxHp).toBe(360_000);
    expect(t.survives).toBe(true);
    const without = computeHit(ev({ unmitigatedDamage: 320_000, targets: "mt" }), planWith([], { party: plan.party }), testCatalog).targets[0]!;
    expect(without.survives).toBe(false);
  });

  test("invuln negates damage", () => {
    const plan = planWith([place(0, "invuln", 95)]);
    const t = computeHit(ev({ unmitigatedDamage: 9_999_999, targets: "mt" }), plan, testCatalog).targets[0]!;
    expect(t).toMatchObject({ invuln: true, taken: 0, survives: true });
  });

  test("worst is the target with least HP left", () => {
    const plan = planWith([place(0, "wall", 95)]);
    plan.party.forEach((m) => (m.maxHp = 200_000));
    plan.party[6]!.maxHp = 150_000;
    const r = computeHit(ev(), plan, testCatalog);
    expect(r.worst?.slot).toBe(6);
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
    plan.party[0]!.maxHp = 300_000;
    const [a, b] = computeTimeline(timeline, plan, testCatalog);
    expect(a!.targets[3]).toMatchObject({ taken: 0, shieldAbsorbed: 20_000 });
    expect(b!.targets[3]).toMatchObject({ taken: 10_000, shieldAbsorbed: 10_000 });
  });

  test("a recast shield is a fresh instance", () => {
    const timeline = makeTimeline({
      events: [ev({ id: "a", tSec: 10, unmitigatedDamage: 30_000 }), ev({ id: "b", tSec: 200, unmitigatedDamage: 30_000 })],
    });
    const plan = planWith([place(0, "veil", 5), place(0, "veil", 195)]);
    plan.party[0]!.maxHp = 300_000;
    const results = computeTimeline(timeline, plan, testCatalog);
    expect(results.map((r) => r.targets[3]!.taken)).toEqual([0, 0]);
  });
});

describe("tank damage", () => {
  test("Tank Mastery isn't applied again: FFLogs values already include it", () => {
    const r = computeHit(ev({ targets: "mt" }), makePlan(), testCatalog);
    expect(r.targets[0]).toMatchObject({ afterMit: 100_000, mitPct: 0, mitigations: [] });
  });

  test("tanks use tankUnmitigatedDamage, everyone else unmitigatedDamage", () => {
    const plan = planWith([place(0, "rep", 95)]);
    const r = computeHit(ev({ tankUnmitigatedDamage: 500_000, hits: 2 }), plan, testCatalog);
    expect(r.targets.map((t) => t.unmitigated)).toEqual([1_000_000, 1_000_000, ...Array(6).fill(200_000)]);
    expect(r.targets[0]!.afterMit).toBe(900_000);
  });

  test("defaults.damageTaken scales the hit per role and damage type", () => {
    const defaults = { damageTaken: { magical: { tank: 0.7, melee: 1.05, ranged: 1.1 }, physical: { melee: 0.9 } } };
    const plan = makePlan();
    const taken = (over: Partial<TimelineEvent>) => {
      const { targets } = computeHit(ev(over), plan, testCatalog, new Map(), defaults);
      return Object.fromEntries(targets.map((t) => [JOB_ROLE[plan.party[t.slot]!.job], t.unmitigated]));
    };
    const same = { tank: 100_000, healer: 100_000, melee: 100_000, ranged: 100_000, caster: 100_000 };
    expect(taken({ hits: 2 })).toEqual({ tank: 140_000, healer: 200_000, melee: 210_000, ranged: 220_000, caster: 200_000 });
    expect(taken({ damageType: "physical" })).toEqual({ ...same, melee: 90_000 });
    expect(taken({ tankUnmitigatedDamage: 80_000 }).tank).toBe(80_000);
    expect(taken({ targets: "mt" })).toEqual({ tank: 100_000 });
    for (const over of [{ ignoresMitigation: true }, { damageType: "darkness" }, { damageType: undefined }] as const) expect(taken(over)).toEqual(same);
  });

  test("ignoresMitigation: mits do nothing, shields still absorb", () => {
    const plan = planWith([place(0, "rep", 95), place(0, "veil", 95)]);
    plan.party[0]!.maxHp = 300_000;
    const t = computeHit(ev({ ignoresMitigation: true }), plan, testCatalog).targets[4]!;
    expect(t).toMatchObject({ mitigations: [], afterMit: 100_000, shieldAbsorbed: 30_000, taken: 70_000 });
  });
});

describe("stacking", () => {
  test("same stack group: only the strongest mit counts, the rest are reported", () => {
    const plan = planWith([place(6, "troub", 95), place(6, "tact10", 95)]);
    const t = computeHit(ev(), plan, testCatalog).targets[2]!;
    expect(t.afterMit).toBe(85_000);
    expect(t.mitigations.map((m) => m.skillId)).toEqual(["troub"]);
    expect(t.suppressed).toMatchObject([{ skillId: "tact10", byName: "Troub" }]);
  });

  test("the same mit from two casters doesn't stack", () => {
    const plan = planWith([place(0, "rep", 95), place(1, "rep", 96)]);
    const t = computeHit(ev(), plan, testCatalog).targets[3]!;
    expect(t.afterMit).toBe(90_000);
    expect(t.suppressed).toHaveLength(1);
  });

  test("a newer shield of the same group overwrites the older one, even after it ends", () => {
    // galv (100p = 5k) on slot 4 at 90, eprog (200p = 10k, party) at 92 ending at 122, then a hit at 125.
    const plan = planWith([place(3, "galv", 90, 4), place(3, "eprog", 92)]);
    const t = computeHit(ev(), plan, testCatalog).targets[4]!;
    expect(t.shields.map((s) => s.skillId)).toEqual(["eprog"]);
    expect(t.shieldAbsorbed).toBe(10_000);
    const later = computeHit(ev({ tSec: 121 }), planWith([place(3, "galv", 92, 4), place(3, "eprog", 91)]), testCatalog).targets[4]!;
    expect(later.shields.map((s) => s.skillId)).toEqual(["galv"]);
  });

  test("stacked shields refresh after being broken, one hit at a time", () => {
    // 100p = 5k barrier, 2 refreshes: up to 15k over three hits of 6k; overflow goes through.
    const plan = planWith([place(3, "haima", 95, 4)]);
    const t = computeHit(ev({ unmitigatedDamage: 6_000, hits: 3 }), plan, testCatalog).targets[4]!;
    expect(t.shieldAbsorbed).toBe(15_000);
    expect(t.taken).toBe(3_000);
  });

  test("conditional effect needs the caster's buff active at cast time", () => {
    const withWall = planWith([place(0, "wall", 90), place(0, "interv", 95, 1)]);
    // On the OT.
    expect(computeHit(ev({ targets: "ot" }), withWall, testCatalog).targets[0]!.afterMit).toBe(81_000);
    const without = planWith([place(0, "interv", 95, 1)]);
    expect(computeHit(ev({ targets: "ot" }), without, testCatalog).targets[0]!.afterMit).toBe(90_000);
    const wallAfter = planWith([place(0, "wall", 96), place(0, "interv", 95, 1)]);
    expect(computeHit(ev({ targets: "ot" }), wallAfter, testCatalog).targets[0]!.afterMit).toBe(90_000);
  });
});

describe("with real job data", () => {
  test("Troubadour + Tactician + Shield Samba = one 15%", () => {
    const plan = planWith([place(6, "troubadour", 95)]);
    plan.party[5] = { slot: 5, job: "MCH" };
    plan.party[4] = { slot: 4, job: "DNC" };
    plan.placements.push(place(5, "tactician", 95), place(4, "shield-samba", 95));
    expect(computeHit(ev(), plan, CATALOG).targets[2]!.afterMit).toBe(85_000);
  });

  test("Kerachole and Taurochole don't stack", () => {
    const plan = planWith([place(3, "kerachole", 95), place(3, "taurochole", 95, 7)]);
    plan.party[3] = { slot: 3, job: "SGE" };
    expect(computeHit(ev(), plan, CATALOG).targets[7]!.afterMit).toBe(90_000);
  });

  test("Intervention gets +10% under the Paladin's Rampart", () => {
    const plan = planWith([place(0, "rampart", 90), place(0, "intervention", 95, 1)]);
    // At 100s the 4s Knight's Resolve has ended: 10% + 10% bonus remain.
    expect(computeHit(ev({ targets: "ot" }), plan, CATALOG).targets[0]!.afterMit).toBe(81_000);
    const noRampart = planWith([place(0, "intervention", 95, 1)]);
    expect(computeHit(ev({ targets: "ot" }), noRampart, CATALOG).targets[0]!.afterMit).toBe(90_000);
  });

  test("Reprisal + Addle on a magical raidwide = ×0.81", () => {
    const plan = planWith([place(0, "reprisal", 95), place(7, "addle", 95)]);
    expect(computeHit(ev(), plan, CATALOG).targets[2]!.afterMit).toBe(81_000);
  });

  test("Feint is 10% physical / 5% magical", () => {
    const plan = planWith([place(4, "feint", 95)]);
    expect(computeHit(ev({ damageType: "physical" }), plan, CATALOG).targets[7]!.afterMit).toBe(90_000);
    expect(computeHit(ev({ damageType: "magical" }), plan, CATALOG).targets[7]!.afterMit).toBe(95_000);
  });
});
