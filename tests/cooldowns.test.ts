import { describe, expect, test } from "bun:test";
import { simulateCharges, unavailableWindows, validatePlacement, validatePlan } from "../shared/cooldowns.ts";
import type { Placement } from "../shared/types.ts";
import { makePlan } from "./fixtures.ts";
import { testCatalog } from "./catalog.ts";

let nextId = 0;
const place = (slot: number, skillId: string, tSec: number, extra: Partial<Placement> = {}): Placement => ({
  id: `p${nextId++}`, slot, skillId, tSec, ...extra,
});
const ctxWith = (placements: Placement[], level = 100) => ({
  plan: makePlan({ placements }),
  timeline: { level, durationSec: 600 },
  catalog: testCatalog,
});
const codes = (vs: { code: string }[]) => vs.map((v) => v.code);

describe("simulateCharges", () => {
  test("single charge: second use must wait the full recast", () => {
    expect(simulateCharges([0, 59], 60).map((r) => r.ok)).toEqual([true, false]);
    expect(simulateCharges([0, 60], 60).map((r) => r.ok)).toEqual([true, true]);
  });

  test("evaluated in time order regardless of input order", () => {
    expect(simulateCharges([60, 0], 60).map((r) => [r.tSec, r.ok])).toEqual([[0, true], [60, true]]);
  });

  test("two charges recharge one at a time", () => {
    // 30s recast, 2 charges: 0 and 1 use both; next charge at 30, then 60.
    const r = simulateCharges([0, 1, 29, 30, 31, 60], 30, 2);
    expect(r.map((u) => u.ok)).toEqual([true, true, false, true, false, true]);
    expect(r[2]!.nextChargeAt).toBe(30);
    expect(r[4]!.nextChargeAt).toBe(60);
  });

  test("charges cap at max", () => {
    // Idle for a long time still only banks 2.
    expect(simulateCharges([0, 1000, 1001, 1002], 30, 2).map((u) => u.ok)).toEqual([true, true, true, false]);
  });

  test("a failed use consumes nothing", () => {
    expect(simulateCharges([0, 30, 60], 60).map((u) => u.ok)).toEqual([true, false, true]);
  });
});

describe("validatePlan", () => {
  test("clean plan has no violations", () => {
    expect(validatePlan(ctxWith([place(0, "wall", 10), place(0, "wall", 130), place(1, "rep", 10)]))).toEqual([]);
  });

  test("recast conflicts are per slot", () => {
    // Two tanks can both Rep at the same time; one tank cannot twice.
    expect(validatePlan(ctxWith([place(0, "rep", 10), place(1, "rep", 10)]))).toEqual([]);
    const vs = validatePlan(ctxWith([place(0, "rep", 10), place(0, "rep", 40)]));
    expect(codes(vs)).toEqual(["cooldown"]);
    expect(vs[0]!.message).toContain("ready at 1:10.0");
  });

  test("shared recast groups", () => {
    expect(codes(validatePlan(ctxWith([place(0, "cd-a", 10), place(0, "cd-b", 20)])))).toEqual(["cooldown"]);
    expect(validatePlan(ctxWith([place(0, "cd-a", 10), place(0, "cd-b", 35)]))).toEqual([]);
  });

  test("wrong job, level, bounds, target, unknown", () => {
    expect(codes(validatePlan(ctxWith([place(2, "wall", 10)])))).toEqual(["wrong-job"]);
    expect(codes(validatePlan(ctxWith([place(0, "lv100", 10)], 90)))).toEqual(["level"]);
    expect(codes(validatePlan(ctxWith([place(0, "wall", -11)])))).toEqual(["bounds"]); // prepull 10
    expect(validatePlan(ctxWith([place(0, "wall", -10)]))).toEqual([]);
    expect(codes(validatePlan(ctxWith([place(0, "wall", 601)])))).toEqual(["bounds"]);
    expect(codes(validatePlan(ctxWith([place(0, "wall", 10, { targetSlot: 3 })])))).toEqual(["target"]);
    expect(codes(validatePlan(ctxWith([place(0, "nope", 10)])))).toEqual(["unknown-skill"]);
  });
});

describe("validatePlacement", () => {
  test("reports the candidate's own conflict", () => {
    const existing = place(0, "wall", 100);
    const vs = validatePlacement(place(0, "wall", 150, { id: "new" }), ctxWith([existing]));
    expect(vs.map((v) => [v.placementId, v.code])).toEqual([["new", "cooldown"]]);
  });

  test("reports existing placements the candidate invalidates", () => {
    const existing = place(0, "wall", 100, { id: "old" });
    const vs = validatePlacement(place(0, "wall", 50, { id: "new" }), ctxWith([existing]));
    expect(vs.map((v) => [v.placementId, v.code])).toEqual([["old", "cooldown"]]);
  });

  test("moving a placement ignores its old position", () => {
    const p = place(0, "wall", 100, { id: "same" });
    expect(validatePlacement({ ...p, tSec: 150 }, ctxWith([p]))).toEqual([]);
  });

  test("pre-existing problems are not re-reported", () => {
    const ctx = ctxWith([place(0, "rep", 10), place(0, "rep", 20)]);
    expect(validatePlacement(place(0, "wall", 300), ctx)).toEqual([]);
  });
});

describe("unavailableWindows", () => {
  test("single-charge skill: [use, use + recast)", () => {
    const plan = makePlan({ placements: [place(0, "wall", 10), place(0, "wall", 200)] });
    expect(unavailableWindows(plan, testCatalog, 0, "wall")).toEqual([[10, 130], [200, 320]]);
    expect(unavailableWindows(plan, testCatalog, 1, "wall")).toEqual([]);
  });

  test("charged skill: only while no charges remain", () => {
    const plan = makePlan({ placements: [place(2, "bubble", 0), place(2, "bubble", 5), place(2, "bubble", 100)] });
    expect(unavailableWindows(plan, testCatalog, 2, "bubble")).toEqual([[5, 30]]);
  });

  test("shared group: using one locks the other", () => {
    const plan = makePlan({ placements: [place(0, "cd-a", 10)] });
    expect(unavailableWindows(plan, testCatalog, 0, "cd-b")).toEqual([[10, 35]]);
  });
});
