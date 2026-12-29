import { describe, expect, test } from "bun:test";
import { TimelineSchema } from "../shared/schema.ts";
import { applyDamage } from "../scripts/lib/damageImport.ts";
import { phaseWindow, type Log, type RawEvent } from "../scripts/lib/fflogs/cache.ts";
import { aggregateCasts } from "../scripts/lib/fflogs/casts.ts";
import { summarizeDamage } from "../scripts/lib/fflogs/damage.ts";
import { median, mode, quantile, timeClusters } from "../scripts/lib/fflogs/stats.ts";
import { convertPhaseTimeline } from "../scripts/lib/phaseImport.ts";

const JOBS = ["Warrior", "Paladin", "WhiteMage", "Sage", "Monk", "Ninja", "Bard", "BlackMage"];
const PARTY = [1, 2, 3, 4, 5, 6, 7, 8];
const BOSS = 100;
const START = 50_000;
const names = new Map([[1, "attack"], [10, "Raid"], [20, "Buster"], [30, "Stack"], [40, "Burns"], [50, "Gaze"], [60, "Flare"]]);
const abilities = [{ gameID: 10, name: "Raid", type: 1024 }, { gameID: 20, name: "Buster", type: 128 }];

const hit = (tSec: number, abilityGameID: number, targetID: number, unmitigatedAmount?: number, extra: Partial<RawEvent> = {}): RawEvent => ({
  type: "damage", timestamp: START + tSec * 1000, abilityGameID, targetID, unmitigatedAmount,
  targetResources: { maxHitPoints: targetID <= 2 ? 300_000 : 200_000 }, ...extra,
});
const cast = (tSec: number, abilityGameID: number, type = "cast"): RawEvent => ({ type, timestamp: START + tSec * 1000, abilityGameID, sourceID: BOSS });

function log(code: string, playerDamage: RawEvent[], casts: RawEvent[] = [], jobs = JOBS): Log {
  return {
    target: { code, fightID: 1 },
    fight: {
      startTime: 0, endTime: 200_000, phaseStart: START, phaseEnd: 200_000,
      actors: [
        ...jobs.map((subType, i) => ({ id: i + 1, name: `P${i + 1}`, type: "Player", subType })),
        { id: BOSS, name: "Boss", type: "NPC", subType: "Boss" },
      ],
    },
    // Two pages, to check they are joined.
    streams: { casts: [{ data: casts }], playerDamage: [{ data: playerDamage.slice(0, 1) }, { data: playerDamage.slice(1) }] },
  };
}
const auto = hit(1, 1, 1, 5_000); // makes player 1 the main tank
const raid = (tSec: number, amount: number, ids = PARTY) => ids.map((id) => hit(tSec, 10, id, amount));
const analyze = (events: RawEvent[], opts = {}) => summarizeDamage([log("a", [auto, ...raid(5, 100), ...events])], names, abilities, opts);
const rowsOf = (events: RawEvent[], id: number, opts = {}) => analyze(events, opts).rows.filter((r) => r.abilityGameID === id);

describe("stats", () => {
  test("median, quantile, mode", () => {
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(quantile([0, 10], 0.25)).toBe(2.5);
    expect(median([])).toBeNaN();
    expect(mode([3, 1, 3])).toBe(3);
  });
  test("timeClusters splits on gaps between neighbours", () => {
    const at = (...ts: number[]) => ts.map((tRel) => ({ tRel }));
    expect(timeClusters(at(0, 1, 2, 5), 1.5).map((c) => c.length)).toEqual([3, 1]);
  });
});

describe("phaseWindow", () => {
  const fight = { startTime: 0, endTime: 100, phaseTransitions: [{ id: 1, startTime: 0 }, { id: 2, startTime: 40 }] };
  test("phase, last phase, whole fight, missing phase", () => {
    expect(phaseWindow(fight, 1)).toEqual({ phaseStart: 0, phaseEnd: 40 });
    expect(phaseWindow(fight, 2)).toEqual({ phaseStart: 40, phaseEnd: 100 });
    expect(phaseWindow(fight, 0)).toEqual({ phaseStart: 0, phaseEnd: 100 });
    expect(phaseWindow(fight, 3)).toBeUndefined();
  });
});

describe("aggregateCasts", () => {
  test("ignores begincast, takes medians from phase start, splits repeats", () => {
    const rows = aggregateCasts([
      log("a", [], [cast(8, 10, "begincast"), cast(10, 10), cast(30, 10)]),
      log("b", [], [cast(11, 10), cast(11.2, 10)]),
    ], names);
    expect(rows.map((r) => [r.tRel, r.logsPresent])).toEqual([[11, 2], [30, 1]]);
    expect(rows[0]).toMatchObject({ abilityName: "Raid", sourceName: "Boss", min: 10, max: 11.2, castsPerLog: { 1: 1, 2: 1 } });
  });
});

describe("summarizeDamage", () => {
  test("takes the median over logs and maps the damage type", () => {
    const { rows, partySize } = summarizeDamage([log("a", raid(5, 100)), log("b", raid(6, 300))], names, abilities);
    expect(partySize).toBe(8);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      tRel: 5.5, damageType: "magical", logsPresent: 2, hitsPerTarget: 1,
      unmitigated: { median: 200, n: 16 }, suggested: { kind: "raidwide", targets: "party" },
    });
  });

  test("leaves out auto-attacks, combined DoTs, and vulnerable or absorbed amounts", () => {
    const { rows } = analyze([
      hit(20, 500000, 3, 999, { tick: true }),
      hit(30, 30, 3, 100), hit(30, 30, 4, 900, { multiplier: 1.5 }), hit(30, 30, 5),
    ]);
    expect(rows.map((r) => r.abilityGameID)).toEqual([10, 30]);
    expect(rows[1]).toMatchObject({ damageType: "unknown", unmitigated: { median: 100, n: 1 } });
  });

  test("suggests kind and targets from who was hit", () => {
    const suggestion = (events: RawEvent[]) => {
      const { kind, targets } = rowsOf(events, events[0]!.abilityGameID!)[0]!.suggested;
      return `${kind}/${targets}`;
    };
    expect(suggestion([hit(20, 20, 1, 9)])).toBe("tankbuster/mt");
    expect(suggestion([hit(20, 20, 2, 9)])).toBe("tankbuster/ot");
    expect(suggestion([hit(20, 20, 1, 9), hit(20, 20, 2, 9)])).toBe("tankbuster/tanks");
    expect(suggestion([3, 4, 5, 6].map((id) => hit(20, 30, id, 9)))).toBe("stack/party");
    expect(suggestion([hit(20, 60, 5, 9)])).toBe("spread/random");
    expect(suggestion(PARTY.map((id) => hit(20, 50, id, 0)))).toBe("info/none");
    expect(suggestion([hit(20, 40, 5, 9, { tick: true })])).toBe("dot/party");
  });

  test("a 4-player fight needs only 4 targets for a raidwide", () => {
    const light = log("a", raid(5, 100, [1, 2, 3, 4]), [], ["Warrior", "WhiteMage", "Monk", "Bard"]);
    const { partySize, rows } = summarizeDamage([light], names, abilities);
    expect(partySize).toBe(4);
    expect(rows[0]!.suggested.kind).toBe("raidwide");
  });

  test("joinDots makes one row per application", () => {
    const ticks = [20, 23, 26, 60].map((t, i) => hit(t, 40, 5, 100 + i * 10, { tick: true }));
    expect(rowsOf(ticks, 40)).toHaveLength(4);
    const joined = rowsOf(ticks, 40, { joinDots: true });
    expect(joined.map((r) => [r.tRel, r.hitsPerTarget, r.unmitigated.median])).toEqual([[20, 3, 110], [60, 1, 130]]);
  });

  test("splits tank and other medians", () => {
    const { rows } = analyze(PARTY.map((id) => hit(20, 30, id, id <= 2 ? 70 : 100)));
    expect(rows.find((r) => r.abilityGameID === 30)).toMatchObject({ tankMedian: 70, tankN: 2, baseMedian: 100, baseN: 6 });
  });

  describe("role multipliers", () => {
    // Players 1-2 are tanks, 3-4 healers, 5-6 melee, 7 ranged, 8 caster.
    const amount = (id: number) => (id <= 2 ? 70 : id === 5 || id === 6 ? 105 : id === 7 ? 110 : 100);
    const magical = [10, 30, 60].map((gameID) => ({ gameID, name: "", type: 1024 }));
    const raids = (ids: number[]) => Array.from({ length: 10 }, (_, i) =>
      ids.flatMap((id, k) => PARTY.map((p) => hit(20 + i * 10 + k * 3, id, p, amount(p))))).flat();
    const run = (events: RawEvent[]) => summarizeDamage([log("a", events)], names, magical);

    test("are measured on party-wide hits, and other hits are converted to the healer/caster amount", () => {
      const { damageTaken, rows } = run([...raids([10, 30, 60]), hit(150, 10, 5, 210)]);
      expect(damageTaken).toEqual({ magical: { tank: 0.7, melee: 1.05, ranged: 1.1 } });
      expect(rows.find((r) => r.tRel === 20)).toMatchObject({ baseMedian: 100, baseN: 6, tankMedian: 70 });
      expect(rows.at(-1)).toMatchObject({ unmitigated: { median: 210 }, baseMedian: 200 }); // only a melee was hit
    });

    test("need three abilities for a tank multiplier", () => {
      expect(run(raids([10, 30])).damageTaken).toEqual({ magical: { melee: 1.05, ranged: 1.1 } });
    });

    test("ignore hits that miss part of the party", () => {
      expect(run(raids([10, 30, 60]).filter((e) => e.targetID !== 3)).damageTaken).toEqual({});
    });
  });

  test("ignores DoT ticks that share a moment with another DoT", () => {
    const tick = (t: number, id: number, amount: number) => hit(t, id, 5, amount, { tick: true, amount });
    const [burns] = rowsOf([tick(20, 40, 50), tick(20, 60, 50), tick(23, 40, 99)], 40, { joinDots: true });
    expect(burns).toMatchObject({ hitsPerTarget: 2, unmitigated: { median: 99, n: 1 } });
  });

  test("detects DoTs that ignore mitigation", () => {
    const ticks = (landed: (mult: number) => number) => Array.from({ length: 24 }, (_, i) => {
      const multiplier = 1 - (i % 4) / 10;
      return hit(20 + i * 3, 40, 5, Math.round(landed(multiplier) / multiplier), { tick: true, amount: landed(multiplier), multiplier });
    });
    expect(rowsOf(ticks(() => 700), 40, { joinDots: true })[0]).toMatchObject({ ignoresMitigation: true, unmitigated: { median: 700 } });
    expect(rowsOf(ticks((m) => 700 * m), 40, { joinDots: true })[0]!.ignoresMitigation).toBeUndefined();
  });

  test("max HP ignores a short buff", () => {
    const buffed = hit(40, 10, 1, 100, { targetResources: { maxHitPoints: 360_000 } });
    const { jobHp, roleHp } = analyze([buffed]);
    expect(jobHp.WAR).toMatchObject({ median: 300_000, n: 1 });
    expect(roleHp.tank).toMatchObject({ median: 300_000, n: 2 });
  });
});

test("output imports into a valid timeline", () => {
  const logs = [log("a", [auto, ...raid(11, 100), hit(21, 20, 1, 900)], [cast(10, 10), cast(20, 20)])];
  const summary = { encounter: { encounterId: 7, name: "Test" }, phase: 0, logs: 1 };
  const timeline = convertPhaseTimeline({ ...summary, casts: aggregateCasts(logs, names) }, {
    id: "test", name: "Test", boss: "Boss", category: "test", level: 100, minPresence: 0.5, mergeWindowSec: 1.5, generatedAt: "2026-01-01",
  });
  const result = applyDamage(timeline, { ...summary, ...summarizeDamage(logs, names, abilities) }).timeline;
  expect(TimelineSchema.safeParse(result).success).toBe(true);
  expect(result.source?.generatedFrom).toContain("Test, whole fight");
  expect(result.events).toMatchObject([
    { id: "raid-1", kind: "raidwide", damageType: "magical", unmitigatedDamage: 100 },
    { id: "buster-1", kind: "tankbuster", targets: "mt", damageType: "physical", unmitigatedDamage: 900 },
  ]);
});
