import { describe, expect, test } from "bun:test";
import { TimelineSchema } from "../shared/schema.ts";
import { convertPhaseTimeline, type PhaseCast, type PhaseOutput } from "../scripts/lib/phaseImport.ts";

const cast = (tRel: number, abilityName: string, abilityGameID: number, logsPresent: number): PhaseCast => ({
  tRel, min: tRel - 0.5, max: tRel + 0.5, abilityGameID, abilityName, sourceName: "Boss", logsPresent,
});

const src: PhaseOutput = {
  encounter: { encounterId: 1, name: "Test" },
  phase: 1,
  logs: 30,
  casts: [
    cast(10, "Raidwide", 100, 30),
    cast(20.0, "Blowout", 200, 19), // variants of one mechanic split across logs
    cast(20.1, "Blowout", 201, 11),
    cast(25, "Rare Wipe Thing", 300, 2), // seen in too few logs
    cast(40, "Raidwide", 100, 30),
    cast(55, "", 400, 30), // unnamed ability
  ],
};
const opts = {
  id: "test-p1", name: "Test P1", boss: "Boss", category: "test", level: 100,
  minPresence: 0.5, mergeWindowSec: 1.5, generatedAt: "2026-01-01",
};

describe("convertPhaseTimeline", () => {
  const tl = convertPhaseTimeline(src, opts);

  test("produces a schema-valid timeline", () => {
    expect(TimelineSchema.safeParse(tl).success).toBe(true);
  });

  test("merges variants, drops rare casts, numbers repeats", () => {
    expect(tl.events.map((e) => e.id)).toEqual(["raidwide-1", "blowout-1", "raidwide-2", "unknown-400-1"]);
    const blowout = tl.events[1]!;
    expect(blowout.abilityId).toBe(200);
    expect(blowout.note).toBe("variants: 200, 201");
    expect(tl.durationSec).toBe(56);
  });

  test("leaves out excluded abilities and records the party size", () => {
    const light = convertPhaseTimeline(src, { ...opts, exclude: [100], partySize: 4 });
    expect(light.events.map((e) => e.id)).toEqual(["blowout-1", "unknown-400-1"]);
    expect(light.partySize).toBe(4);
    expect(tl.partySize).toBeUndefined();
  });

  test("new events are unannotated", () => {
    expect(tl.events.every((e) => e.kind === "info" && e.targets === "none" && e.damageType === undefined)).toBe(true);
  });

  test("re-import keeps annotations but refreshes times", () => {
    const annotated = tl.events.map((e) =>
      e.id === "raidwide-1"
        ? { ...e, tSec: 999, kind: "raidwide" as const, targets: "party" as const, damageType: "magical" as const, unmitigatedDamage: 100000 }
        : e,
    );
    const again = convertPhaseTimeline(src, opts, annotated);
    expect(again.events[0]).toMatchObject({
      id: "raidwide-1", tSec: 10, kind: "raidwide", targets: "party", damageType: "magical", unmitigatedDamage: 100000,
    });
    expect(again.events[2]!.kind).toBe("info");
  });

  test("placeholder damage fills only events without real data", () => {
    const annotated = tl.events.map((e) =>
      e.id === "raidwide-1"
        ? { ...e, kind: "tankbuster" as const, targets: "mt" as const, damageType: "physical" as const, unmitigatedDamage: 250000 }
        : e,
    );
    const withPh = convertPhaseTimeline(src, { ...opts, placeholderDamage: 100000 }, annotated);
    expect(withPh.events[0]).toMatchObject({ kind: "tankbuster", unmitigatedDamage: 250000 });
    expect(withPh.events[0]!.placeholder).toBeUndefined();
    expect(withPh.events[1]).toMatchObject({
      kind: "raidwide", targets: "party", damageType: "magical", unmitigatedDamage: 100000, placeholder: true,
    });
    expect(TimelineSchema.safeParse(withPh).success).toBe(true);
  });
});
