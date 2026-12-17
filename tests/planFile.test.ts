import { describe, expect, test } from "bun:test";
import { parsePlanFile, PlanFileError, planFileName, toPlanFile } from "../shared/planFile.ts";
import { makePlan } from "./fixtures.ts";

describe("plan files", () => {
  test("round-trips several plans", () => {
    const plans = [makePlan({ name: "A" }), makePlan({ name: "B", placements: [{ id: "a", slot: 0, skillId: "reprisal", tSec: 3 }] })];
    const text = toPlanFile(plans, new Date("2026-01-02T03:04:05Z"));
    expect(JSON.parse(text).exportedAt).toBe("2026-01-02T03:04:05.000Z");
    expect(parsePlanFile(text)).toEqual(plans);
  });

  test("accepts a bare plan object", () => {
    const plan = makePlan({ name: "bare" });
    expect(parsePlanFile(JSON.stringify(plan))).toEqual([plan]);
  });

  test("gives readable errors", () => {
    const err = (text: string) => {
      try {
        parsePlanFile(text);
      } catch (e) {
        expect(e).toBeInstanceOf(PlanFileError);
        return (e as Error).message;
      }
      throw new Error("expected failure");
    };
    expect(err("{nope")).toContain("not valid JSON");
    expect(err(JSON.stringify({ some: "thing" }))).toContain("not a mitigation plan");
    expect(err(JSON.stringify({ format: "anotha-mit-planner", version: 99, plans: [] }))).toContain("newer");
    const broken = { ...makePlan(), placements: [{ id: "a", slot: 9, skillId: "reprisal", tSec: 0 }] };
    expect(err(toPlanFile([broken]))).toMatch(/Plan 1 is invalid at placements\.0\.slot/);
  });

  test("planFileName slugifies", () => {
    expect(planFileName("Week 1: P1 / Reprisal!")).toBe("week-1-p1-reprisal.json");
    expect(planFileName(undefined, "dancing-mad-p1")).toBe("dancing-mad-p1.json");
    expect(planFileName("✨")).toBe("plan.json");
  });
});
