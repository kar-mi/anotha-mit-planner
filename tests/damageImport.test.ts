import { describe, expect, test } from "bun:test";
import { TimelineSchema } from "../shared/schema.ts";
import type { Timeline, TimelineEvent } from "../shared/types.ts";
import { applyDamage, eventAbilityIds, type DamageOutput, type DamageRow } from "../scripts/lib/damageImport.ts";

const placeholder = { kind: "raidwide", targets: "party", damageType: "magical", unmitigatedDamage: 100_000, placeholder: true } as const;
const ev = (id: string, tSec: number, name: string, abilityId: number, extra: Partial<TimelineEvent> = {}): TimelineEvent =>
  ({ id, tSec, name, abilityId, ...placeholder, ...extra }) as TimelineEvent;

const row = (tRel: number, abilityName: string, abilityGameID: number, extra: Partial<DamageRow> = {}): DamageRow => ({
  tRel, abilityName, abilityGameID,
  damageType: "magical",
  logsPresent: 100,
  hitsPerTarget: 1,
  unmitigated: { median: 200_000, n: 700 },
  suggested: { kind: "raidwide", targets: "party", confidence: "high" },
  ...extra,
});

const timeline: Timeline = {
  id: "t", name: "T", boss: "B", category: "c", level: 100, durationSec: 100,
  events: [
    ev("trap-1", 10, "Trap", 11), // cast-only; its damage comes from a different id under trap-2
    ev("trap-2", 15, "Trap", 12),
    ev("fire-1", 20, "Fire", 21, { note: "variants: 21, 22" }),
    ev("buster-1", 30, "Buster", 31),
    ev("gaze-1", 40, "Gaze", 41),
    ev("hand-1", 50, "Hand", 51, { kind: "tankbuster", targets: "mt", damageType: "physical", unmitigatedDamage: 1, placeholder: undefined }),
    ev("multi-1", 60, "Multi", 61),
    ev("rare-1", 70, "Rare", 71),
  ],
};

const damage: DamageOutput = {
  encounter: { encounterId: 1, name: "T" },
  phase: 1,
  logs: 100,
  damageTaken: { magical: { tank: 0.7, melee: 1.05 } },
  rows: [
    row(16, "Trap", 12, { suggested: { kind: "stack", targets: "party", confidence: "high" } }),
    row(20.5, "Fire", 21, { logsPresent: 60, unmitigated: { median: 100, n: 300 } }), // variants split across logs
    row(20.6, "Fire", 22, { logsPresent: 40, unmitigated: { median: 200, n: 100 } }),
    row(29, "Buster", 39, { damageType: "physical", suggested: { kind: "tankbuster", targets: "ot", confidence: "high" } }), // name match, before cast
    row(41, "Gaze", 41, { unmitigated: { median: 190_000, n: 8 }, suggested: { kind: "info", targets: "none", confidence: "high" } }),
    row(51, "Hand", 51, { unmitigated: { median: 999, n: 50 } }),
    row(61, "Multi", 61, { hitsPerTarget: 4, unmitigated: { median: 50_000, n: 2500 } }),
    row(71, "Rare", 71, { logsPresent: 5 }), // avoidable: only a few failures took damage
    row(80, "Surprise", 81), // damage with no timeline event
  ],
};

describe("applyDamage", () => {
  const { timeline: out, report } = applyDamage(timeline, damage);
  const get = (id: string) => out.events.find((e) => e.id === id)!;

  test("produces a schema-valid timeline with no placeholders", () => {
    expect(TimelineSchema.safeParse(out).success).toBe(true);
    expect(out.events.some((e) => e.placeholder)).toBe(false);
  });

  test("id matches win over earlier same-name events", () => {
    expect(get("trap-2")).toMatchObject({ kind: "stack", targets: "party", unmitigatedDamage: 200_000 });
    expect(get("trap-1")).toMatchObject({ kind: "info", targets: "none" });
    expect(get("trap-1").unmitigatedDamage).toBeUndefined();
    expect(get("trap-1").damageType).toBeUndefined();
  });

  test("pools variant rows, weighting medians by sample count", () => {
    expect(get("fire-1").unmitigatedDamage).toBe(125);
    expect(get("fire-1").note).toBe("variants: 21, 22");
  });

  test("falls back to name matching within the window, including slightly before the cast", () => {
    expect(get("buster-1")).toMatchObject({ kind: "tankbuster", targets: "ot", damageType: "physical", unmitigatedDamage: 200_000 });
  });

  test("info suggestions and rare rows turn placeholders into info", () => {
    expect(get("gaze-1")).toMatchObject({ kind: "info", targets: "none" });
    expect(get("rare-1")).toMatchObject({ kind: "info", targets: "none" });
  });

  test("sets hits for multi-hit damage", () => {
    expect(get("multi-1")).toMatchObject({ unmitigatedDamage: 50_000, hits: 4 });
  });

  test("keeps hand-edited events unless overwrite", () => {
    expect(get("hand-1")).toEqual(timeline.events[5]!);
    expect(report.skippedHandEdited).toEqual(["hand-1"]);
    const forced = applyDamage(timeline, damage, { overwrite: true }).timeline.events.find((e) => e.id === "hand-1")!;
    expect(forced).toMatchObject({ kind: "raidwide", targets: "party", unmitigatedDamage: 999 });
  });

  test("stores the role multipliers and keeps the other defaults", () => {
    const withHp = { ...timeline, defaults: { maxHp: { tank: 5 }, damageTaken: { physical: { tank: 9 } } } };
    expect(applyDamage(withHp, damage).timeline.defaults).toEqual({ maxHp: { tank: 5 }, damageTaken: damage.damageTaken });
  });

  test("reports common damage rows that matched nothing", () => {
    expect(report.unmatchedRows.map((r) => r.abilityName)).toEqual(["Surprise"]);
  });

  test("is idempotent: a second run changes nothing", () => {
    expect(applyDamage(out, damage).timeline).toEqual(out);
  });
});

test("keeps a separate tank value when tanks and others are hit, and the tank value on tankbusters", () => {
  const split = { tankMedian: 80, tankN: 50, baseMedian: 110, baseN: 150, unmitigated: { median: 105, n: 200 } };
  const run = (extra: Partial<DamageRow>) =>
    applyDamage({ ...timeline, events: [ev("a-1", 10, "A", 1)] }, { ...damage, rows: [row(10, "A", 1, { ...split, ...extra })] }).timeline.events[0]!;
  expect(run({})).toMatchObject({ unmitigatedDamage: 110, tankUnmitigatedDamage: 80 });
  expect(run({ tankN: 3 }).tankUnmitigatedDamage).toBeUndefined();
  const buster = run({ suggested: { kind: "tankbuster", targets: "mt", confidence: "high" }, ignoresMitigation: true });
  expect(buster).toMatchObject({ unmitigatedDamage: 80, ignoresMitigation: true });
  expect(buster.tankUnmitigatedDamage).toBeUndefined();
});

test("eventAbilityIds reads variant notes", () => {
  expect([...eventAbilityIds(ev("x-1", 0, "X", 5, { note: "variants: 5, 6, 7" }))]).toEqual([5, 6, 7]);
});
