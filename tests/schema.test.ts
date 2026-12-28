import { describe, expect, test } from "bun:test";
import { PlanSchema, SkillSchema, TimelineSchema } from "../shared/schema.ts";
import { makePlan, makeTimeline } from "./fixtures.ts";

const messages = (r: { success: boolean; error?: { issues: { message: string }[] } }) =>
  r.error?.issues.map((i) => i.message) ?? [];

describe("TimelineSchema", () => {
  test("accepts a well-formed timeline", () => {
    expect(TimelineSchema.safeParse(makeTimeline()).success).toBe(true);
  });

  test("rejects duplicate event ids", () => {
    const tl = makeTimeline();
    tl.events[1]!.id = tl.events[0]!.id;
    expect(messages(TimelineSchema.safeParse(tl))).toContain('duplicate event id "raidwide-1"');
  });

  test("rejects unsorted events and events past the enrage", () => {
    const unsorted = makeTimeline();
    unsorted.events.reverse();
    expect(messages(TimelineSchema.safeParse(unsorted))).toContain("events must be sorted by tSec");

    const late = makeTimeline({ durationSec: 20 });
    expect(messages(TimelineSchema.safeParse(late)).some((m) => m.includes("after durationSec"))).toBe(true);
  });

  test("rejects non-slug ids and unknown kinds", () => {
    expect(TimelineSchema.safeParse(makeTimeline({ id: "Bad Id" })).success).toBe(false);
    const tl = makeTimeline() as unknown as { events: { kind: string }[] };
    tl.events[0]!.kind = "meteor";
    expect(TimelineSchema.safeParse(tl).success).toBe(false);
  });
});

describe("SkillSchema", () => {
  const reprisal = {
    id: "reprisal", name: "Reprisal", cooldownSec: 60, minLevel: 22,
    effects: [{ kind: "mit", pct: 0.1, damageType: "all", target: "party", durationSec: 15 }],
  };

  test("accepts a role action without a job", () => {
    expect(SkillSchema.safeParse(reprisal).success).toBe(true);
  });

  test("shields need exactly one of hpPct / potency", () => {
    const shield = (extra: object) => ({
      ...reprisal, id: "shield",
      effects: [{ kind: "shield", target: "party", durationSec: 30, ...extra }],
    });
    expect(SkillSchema.safeParse(shield({ hpPct: 0.1 })).success).toBe(true);
    expect(SkillSchema.safeParse(shield({ potency: 400 })).success).toBe(true);
    expect(SkillSchema.safeParse(shield({})).success).toBe(false);
    expect(SkillSchema.safeParse(shield({ hpPct: 0.1, potency: 400 })).success).toBe(false);
  });

  test("mitigation percentages are fractions", () => {
    expect(SkillSchema.safeParse({ ...reprisal, effects: [{ ...reprisal.effects[0], pct: 10 }] }).success).toBe(false);
  });
});

describe("PlanSchema", () => {
  test("accepts a default plan", () => {
    expect(PlanSchema.safeParse(makePlan()).success).toBe(true);
  });

  test("accepts 4-player parties, with placements inside the party", () => {
    const light = makePlan();
    light.party = light.party.slice(0, 4);
    expect(PlanSchema.safeParse(light).success).toBe(true);
    light.placements = [{ id: "a", slot: 4, skillId: "reprisal", tSec: 0 }];
    expect(messages(PlanSchema.safeParse(light))).toContain("placement slot is outside the party");
  });

  test("requires 4 or 8 distinct party slots", () => {
    const short = makePlan();
    short.party.pop();
    expect(PlanSchema.safeParse(short).success).toBe(false);

    const dup = makePlan();
    dup.party[7]!.slot = 0;
    expect(messages(PlanSchema.safeParse(dup))).toContain("party slots must be 0..7, each once");
  });

  test("rejects unknown versions, jobs and out-of-range prepull", () => {
    expect(PlanSchema.safeParse({ ...makePlan(), version: 2 }).success).toBe(false);
    const badJob = makePlan() as unknown as { party: { job: string }[] };
    badJob.party[0]!.job = "BLU";
    expect(PlanSchema.safeParse(badJob).success).toBe(false);
    expect(PlanSchema.safeParse(makePlan({ settings: { prepullSec: 60, shieldPotencyToHp: 50 } })).success).toBe(false);
  });
});
