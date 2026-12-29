import { JOB_ROLE } from "../../../shared/jobs.ts";
import { ROLES } from "../../../shared/schema.ts";
import type { DamageType, Job, Role } from "../../../shared/types.ts";
import type { DamageRow, DamageTaken } from "../damageImport.ts";
import type { Log, RawEvent } from "./cache.ts";
import type { AbilityInfo } from "./client.ts";
import { distribution, median, mode, push, quantile, round, timeClusters } from "./stats.ts";

/** FFLogs ability `type` (damage school) -> our damageType. */
const DAMAGE_TYPE_CODES: Record<number, DamageType> = { 128: "physical", 1024: "magical", 32: "darkness" };
/** FFLogs' "combined DoTs" pseudo-ability: the sum of a target's other DoT ticks, so counting it doubles them. */
const COMBINED_DOTS = 500000;
/** The same ability hitting again more than this many seconds later is a separate row. */
const HIT_GAP_SEC = 2;
/** Solo ticks needed before judging whether a DoT ignores mitigation. */
const MIN_FIXED_SAMPLES = 20;
/** Hits this close together are one raidwide landing. */
const SAME_HIT_SEC = 0.5;
/** Samples an ability needs before its role ratio counts. */
const MIN_RATIO_SAMPLES = 10;
/** Some abilities hit tanks much harder or by a different formula, so one or two can't give a tank multiplier. */
const MIN_TANK_ABILITIES = 3;
/** DoT ticks are 3 s apart; a longer gap means a new application. */
const TICK_GAP_SEC = 4.5;

const FFLOGS_JOBS: Record<string, Job> = {
  Paladin: "PLD", Warrior: "WAR", DarkKnight: "DRK", Gunbreaker: "GNB",
  WhiteMage: "WHM", Scholar: "SCH", Astrologian: "AST", Sage: "SGE",
  Monk: "MNK", Dragoon: "DRG", Ninja: "NIN", Samurai: "SAM", Reaper: "RPR", Viper: "VPR",
  Bard: "BRD", Machinist: "MCH", Dancer: "DNC",
  BlackMage: "BLM", Summoner: "SMN", RedMage: "RDM", Pictomancer: "PCT",
};

interface Hit {
  log: Log;
  tRel: number;
  targetID: number;
  role: Role | undefined;
  /** Undefined for non-tanks, or when no tank took auto-attacks. */
  isMt: boolean | undefined;
  /** Undefined when fully absorbed, taken with a vulnerability debuff, or a DoT tick shared with other DoTs. */
  unmitigated: number | undefined;
  /** Damage after mitigation, before shields. Only for DoT ticks that landed alone. */
  landed: number | undefined;
  tick: boolean;
  /** Ticks this entry stands for when DoTs are joined. */
  count: number;
}

export interface HpSummary { median: number; min: number; max: number; n: number }
export interface AnalyzedDamageRow extends DamageRow {
  min: number;
  max: number;
  /** Players hit in one log -> number of logs. */
  targetsPerLog: Record<number, number>;
  tankShare: number;
  mtShare?: number;
  unmitigated: { median: number; p25: number; p75: number; max: number; n: number };
  /** Median per role; null when that role was never measurably hit. */
  byRole: Record<Role, number | null>;
}
export interface DamageSummary {
  partySize: 4 | 8;
  damageTaken: DamageTaken;
  rows: AnalyzedDamageRow[];
  jobHp: Partial<Record<Job, HpSummary>>;
  roleHp: Partial<Record<Role, HpSummary>>;
}

/** Damage players took, without the combined-DoTs duplicate. */
export const damageEvents = (log: Log) =>
  log.streams.playerDamage.flatMap((p) => p.data).filter(
    (e): e is RawEvent & { abilityGameID: number; targetID: number } =>
      e.type === "damage" && e.abilityGameID !== undefined && e.abilityGameID !== COMBINED_DOTS && e.targetID !== undefined,
  );

export function summarizeDamage(
  logs: Log[],
  names: ReadonlyMap<number, string>,
  abilities: AbilityInfo[],
  opts: { joinDots?: boolean } = {},
): DamageSummary {
  const isAuto = (id: number) => names.get(id)?.toLowerCase() === "attack";
  const typeCodes = new Map<number, number[]>();
  for (const a of abilities) push(typeCodes, a.gameID, a.type);

  const hitsByAbility = new Map<number, Hit[]>();
  const hpByJob = new Map<Job, number[]>();
  const playersHit: number[] = [];
  for (const log of logs) {
    const players = new Map(log.fight.actors.filter((a) => a.type === "Player").map((a) => [a.id, FFLOGS_JOBS[a.subType]]));
    const roleOf = (id: number) => { const job = players.get(id); return job && JOB_ROLE[job]; };
    const events = damageEvents(log).filter((e) => players.has(e.targetID));
    playersHit.push(new Set(events.map((e) => e.targetID)).size);

    // Main tank = the tank that took the most boss auto-attacks.
    const autos = new Map<number, number>();
    for (const e of events) if (isAuto(e.abilityGameID) && roleOf(e.targetID) === "tank") autos.set(e.targetID, (autos.get(e.targetID) ?? 0) + 1);
    const mt = [...autos].sort((a, b) => b[1] - a[1])[0]?.[0];

    // When several DoTs tick on a player at once, FFLogs splits the total evenly between them,
    // whatever each one really did. Only ticks that landed alone can be measured.
    const ticksAt = new Map<string, number>();
    const tickKey = (e: RawEvent) => `${e.targetID}:${e.timestamp}`;
    for (const e of events) if (e.tick) ticksAt.set(tickKey(e), (ticksAt.get(tickKey(e)) ?? 0) + 1);

    const hpByPlayer = new Map<number, number[]>();
    for (const e of events) {
      if (e.targetResources?.maxHitPoints) push(hpByPlayer, e.targetID, e.targetResources.maxHitPoints);
      if (isAuto(e.abilityGameID)) continue;
      const role = roleOf(e.targetID);
      const shared = e.tick === true && ticksAt.get(tickKey(e))! > 1;
      push(hitsByAbility, e.abilityGameID, {
        log, role,
        tRel: (e.timestamp - log.fight.phaseStart) / 1000,
        targetID: e.targetID,
        isMt: role === "tank" && mt !== undefined ? e.targetID === mt : undefined,
        unmitigated: shared || (e.multiplier ?? 1) > 1 ? undefined : e.unmitigatedAmount,
        landed: e.tick && !shared ? (e.amount ?? 0) + (e.absorbed ?? 0) : undefined,
        tick: e.tick === true,
        count: 1,
      });
    }
    // Mode, not max: ignores short max-HP buffs (e.g. Thrill of Battle).
    for (const [id, values] of hpByPlayer) {
      const job = players.get(id);
      if (job) push(hpByJob, job, mode(values));
    }
  }

  const partySize = mode(playersHit) <= 4 ? 4 : 8;
  const byAbility = [...hitsByAbility].map(([id, hits]) => {
    const codes = typeCodes.get(id);
    const fixed = ignoresMitigation(hits);
    if (fixed) for (const h of hits) h.unmitigated = h.landed;
    const damageType: DamageRow["damageType"] = (codes && DAMAGE_TYPE_CODES[mode(codes)]) ?? "unknown";
    return { id, hits, fixed, damageType };
  });
  const damageTaken: DamageTaken = {};
  for (const type of ["physical", "magical"] as const) {
    const multipliers = roleMultipliers(byAbility.filter((a) => a.damageType === type && !a.fixed).map((a) => a.hits), partySize);
    if (Object.keys(multipliers).length) damageTaken[type] = multipliers;
  }

  const rows: AnalyzedDamageRow[] = [];
  for (const { id, hits, fixed, damageType } of byAbility) {
    const base = {
      abilityGameID: id,
      abilityName: names.get(id) ?? `ability#${id}`,
      damageType,
      ...(fixed ? { ignoresMitigation: true as const } : {}),
    };
    const multipliers = !fixed && (damageType === "physical" || damageType === "magical") ? damageTaken[damageType] : undefined;
    const sorted = (opts.joinDots ? joinTicks(hits) : hits).sort((a, b) => a.tRel - b.tRel);
    for (const cluster of timeClusters(sorted, HIT_GAP_SEC)) rows.push({ ...base, ...summarizeHits(cluster, partySize, multipliers) });
  }
  rows.sort((a, b) => a.tRel - b.tRel);

  const hpByRole = new Map<Role, number[]>();
  for (const [job, values] of hpByJob) for (const v of values) push(hpByRole, JOB_ROLE[job], v);
  return { partySize, damageTaken, rows, jobHp: summarizeHp(hpByJob), roleHp: summarizeHp(hpByRole) };
}

/**
 * Damage each role takes relative to healers and casters, from hits that landed on the whole
 * party at once. Each ability counts once (its median), however often it's cast.
 */
function roleMultipliers(abilities: Hit[][], partySize: number): NonNullable<DamageTaken["magical"]> {
  const perAbility = new Map<Role, number[]>();
  for (const hits of abilities) {
    const ratios = new Map<Role, number[]>();
    const byLog = new Map<Log, Hit[]>();
    for (const h of hits) if (!h.tick) push(byLog, h.log, h);
    for (const logHits of byLog.values()) {
      for (const landing of timeClusters(logHits.sort((a, b) => a.tRel - b.tRel), SAME_HIT_SEC)) {
        if (landing.length !== partySize || new Set(landing.map((h) => h.targetID)).size !== partySize) continue;
        const reference = measured(landing.filter((h) => h.role === "healer" || h.role === "caster"));
        if (!reference.length) continue;
        const mean = reference.reduce((a, b) => a + b, 0) / reference.length;
        for (const h of landing) if (h.role && h.unmitigated) push(ratios, h.role, h.unmitigated / mean);
      }
    }
    for (const [role, values] of ratios) if (values.length >= MIN_RATIO_SAMPLES) push(perAbility, role, median(values));
  }
  return Object.fromEntries((["tank", "melee", "ranged"] as const).flatMap((role) => {
    const values = perAbility.get(role) ?? [];
    return values.length >= (role === "tank" ? MIN_TANK_ABILITIES : 1) ? [[role, round(median(values), 3)]] : [];
  }));
}

/**
 * Whether a DoT does fixed damage. FFLogs always divides by the active mitigation, so a DoT that
 * ignores it lands for a steady amount while its `unmitigatedAmount` spreads out.
 */
function ignoresMitigation(hits: Hit[]): boolean {
  const solo = hits.filter((h) => h.landed && h.unmitigated);
  if (solo.length < MIN_FIXED_SAMPLES) return false;
  const spread = (values: number[]) => (quantile(values, 0.75) - quantile(values, 0.25)) / median(values);
  return spread(solo.map((h) => h.landed!)) < spread(solo.map((h) => h.unmitigated!)) / 2;
}

/** One entry per DoT application per target: first tick's time, mean measured tick, tick count. */
function joinTicks(hits: Hit[]): Hit[] {
  const out = hits.filter((h) => !h.tick);
  const byTarget = new Map<string, Hit[]>();
  for (const h of hits) if (h.tick) push(byTarget, `${h.log.target.code}:${h.log.target.fightID}:${h.targetID}`, h);
  for (const ticks of byTarget.values()) {
    ticks.sort((a, b) => a.tRel - b.tRel);
    for (const run of timeClusters(ticks, TICK_GAP_SEC)) {
      const known = measured(run);
      const mean = known.length ? known.reduce((a, b) => a + b, 0) / known.length : undefined;
      out.push({ ...run[0]!, unmitigated: mean, count: run.length });
    }
  }
  return out;
}

const measured = (hits: Hit[]) => hits.map((h) => h.unmitigated).filter((v): v is number => v !== undefined && v > 0);

function summarizeHits(cluster: Hit[], partySize: number, multipliers: DamageTaken["magical"] = {}) {
  const perLog = new Map<Log, Hit[]>();
  for (const h of cluster) push(perLog, h.log, h);
  const logHits = [...perLog.values()];
  const share = (n: number, of: number) => (of ? n / of : 0);

  const targetCounts = logHits.map((hits) => new Set(hits.map((h) => h.targetID)).size);
  const hitsPerTarget = mode(logHits.flatMap((hits) => {
    const counts = new Map<number, number>();
    for (const h of hits) counts.set(h.targetID, (counts.get(h.targetID) ?? 0) + h.count);
    return [...counts.values()];
  }));
  const tankHits = cluster.filter((h) => h.role === "tank");
  const mtKnown = tankHits.filter((h) => h.isMt !== undefined);
  const mtShare = mtKnown.length ? share(mtKnown.filter((h) => h.isMt).length, mtKnown.length) : undefined;
  const values = measured(cluster);
  // Tanks are kept apart, since some hits treat them differently. Everyone else is converted to the healer/caster amount.
  const tankValues = measured(tankHits);
  const baseValues = cluster.filter((h) => h.role !== "tank").flatMap((h) =>
    measured([h]).map((v) => v / (h.role === "melee" || h.role === "ranged" ? (multipliers[h.role] ?? 1) : 1)));

  return {
    tRel: round(median(logHits.map((hits) => hits[0]!.tRel)), 2),
    min: round(cluster[0]!.tRel, 2),
    max: round(cluster.at(-1)!.tRel, 2),
    logsPresent: perLog.size,
    targetsPerLog: distribution(targetCounts),
    hitsPerTarget,
    tankShare: round(share(tankHits.length, cluster.length), 3),
    ...(mtShare === undefined ? {} : { mtShare: round(mtShare, 3) }),
    unmitigated: values.length
      ? {
          median: Math.round(median(values)),
          p25: Math.round(quantile(values, 0.25)),
          p75: Math.round(quantile(values, 0.75)),
          max: quantile(values, 1),
          n: values.length,
        }
      : { median: 0, p25: 0, p75: 0, max: 0, n: 0 },
    ...(tankValues.length ? { tankMedian: Math.round(median(tankValues)), tankN: tankValues.length } : {}),
    ...(baseValues.length ? { baseMedian: Math.round(median(baseValues)), baseN: baseValues.length } : {}),
    byRole: Object.fromEntries(ROLES.map((role) => {
      const v = measured(cluster.filter((h) => h.role === role));
      return [role, v.length ? Math.round(median(v)) : null];
    })) as Record<Role, number | null>,
    suggested: suggest({
      partySize,
      targets: mode(targetCounts),
      tankOnlyLogs: share(logHits.filter((hits) => hits.every((h) => h.role === "tank")).length, logHits.length),
      tankPresentLogs: share(logHits.filter((hits) => hits.some((h) => h.role === "tank")).length, logHits.length),
      mtShare,
      tick: cluster.filter((h) => h.tick).length > cluster.length / 2,
      damagingShare: share(values.length, cluster.length),
    }),
  };
}

/** Guess kind / targets from who got hit. */
function suggest(s: {
  partySize: number; targets: number; tankOnlyLogs: number; tankPresentLogs: number;
  mtShare: number | undefined; tick: boolean; damagingShare: number;
}): DamageRow["suggested"] {
  if (s.tick) return { kind: "dot", targets: "party", confidence: "high" };
  // Mostly 0-damage hits (gazes, failable checks): only failures took damage, so not a planned hit.
  if (s.damagingShare < 0.25) return { kind: "info", targets: "none", confidence: "high" };
  // In a full party, allow for one player dead or untargetable.
  if (s.targets >= (s.partySize === 8 ? 7 : s.partySize)) return { kind: "raidwide", targets: "party", confidence: "high" };
  if (s.tankOnlyLogs >= 0.8) {
    if (s.targets >= 2) return { kind: "tankbuster", targets: "tanks", confidence: "high" };
    if (s.mtShare === undefined) return { kind: "tankbuster", targets: "tanks", confidence: "low" };
    return { kind: "tankbuster", targets: s.mtShare >= 0.7 ? "mt" : s.mtShare <= 0.3 ? "ot" : "tanks", confidence: "high" };
  }
  if (s.targets >= 2 && s.targets <= 3 && s.tankPresentLogs >= 0.8) return { kind: "shared-tb", targets: "tanks", confidence: "low" };
  if (s.targets >= 2) return { kind: "stack", targets: "party", confidence: s.targets % 2 === 0 ? "high" : "low" };
  return { kind: "spread", targets: "random", confidence: "high" };
}

function summarizeHp<K extends string>(samples: Map<K, number[]>): Partial<Record<K, HpSummary>> {
  return Object.fromEntries(
    [...samples].sort(([a], [b]) => a.localeCompare(b)).map(([key, v]) =>
      [key, { median: Math.round(median(v)), min: Math.min(...v), max: Math.max(...v), n: v.length }]),
  ) as Partial<Record<K, HpSummary>>;
}
