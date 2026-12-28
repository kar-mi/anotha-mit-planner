/** On-disk cache of fetched logs: one file per (report, fight, phase), so re-runs cost no API points. */
import { join, resolve } from "node:path";
import { fetchAbilities, fetchFight, gql, type AbilityInfo, type Actor, type FightTarget } from "./client.ts";

export interface RawEvent {
  type?: string;
  timestamp: number;
  abilityGameID?: number;
  sourceID?: number;
  targetID?: number;
  targetResources?: { maxHitPoints?: number };
  /** Damage that got past mitigation and shields. */
  amount?: number;
  absorbed?: number;
  unmitigatedAmount?: number;
  multiplier?: number;
  tick?: boolean;
}
interface EventPage { data: RawEvent[]; nextPageTimestamp?: number | null }

export interface Log {
  target: FightTarget;
  fight: { startTime: number; endTime: number; phaseStart: number; phaseEnd: number; actors: Actor[] };
  streams: { casts: EventPage[]; playerDamage: EventPage[] };
}
/** Recorded when a log lacks the requested phase, so it isn't fetched again. */
export interface SkippedLog { skipped: true; target: FightTarget; reason: string; phases?: number[] }

const ROOT = resolve(import.meta.dir, "../../../.fflogs");
export const CACHE_DIR = join(ROOT, "cache");
export const OUT_DIR = join(ROOT, "out");

const logPath = (t: FightTarget, phase: number) => join(CACHE_DIR, `${t.code}-${t.fightID}-p${phase}.json`);
const abilitiesPath = (code: string) => join(CACHE_DIR, `${code}-abilities.json`);

export const isLogCached = (t: FightTarget, phase: number) => Bun.file(logPath(t, phase)).exists();
export const areAbilitiesCached = (code: string) => Bun.file(abilitiesPath(code)).exists();

/** Phase 0 = the whole fight. Undefined when the fight doesn't have that phase. */
export function phaseWindow(
  fight: { startTime: number; endTime: number; phaseTransitions: { id: number; startTime: number }[] }, phase: number,
): { phaseStart: number; phaseEnd: number } | undefined {
  if (phase === 0) return { phaseStart: fight.startTime, phaseEnd: fight.endTime };
  const startOf = (id: number) => fight.phaseTransitions.find((p) => p.id === id)?.startTime;
  const phaseStart = startOf(phase);
  const phaseEnd = startOf(phase + 1) ?? fight.endTime;
  return phaseStart === undefined || phaseEnd <= phaseStart ? undefined : { phaseStart, phaseEnd };
}

export async function loadLog(token: string, target: FightTarget, phase: number): Promise<Log | SkippedLog> {
  const file = Bun.file(logPath(target, phase));
  if (await file.exists()) return file.json();

  const { phaseTransitions, ...fight } = await fetchFight(token, target);
  const window = phaseWindow({ ...fight, phaseTransitions }, phase);
  let result: Log | SkippedLog;
  if (!window) {
    result = { skipped: true, target, reason: `missing phase ${phase}`, phases: phaseTransitions.map((p) => p.id) };
  } else {
    const events = (args: string) => fetchEventPages(token, target, window.phaseStart, window.phaseEnd, args);
    result = {
      target,
      fight: { ...fight, ...window },
      streams: {
        casts: await events("dataType: Casts, hostilityType: Enemies"),
        playerDamage: await events("dataType: DamageTaken, hostilityType: Friendlies"),
      },
    };
  }
  await Bun.write(file, JSON.stringify(result));
  return result;
}

async function fetchEventPages(token: string, target: FightTarget, startTime: number, endTime: number, args: string) {
  const pages: EventPage[] = [];
  let cursor: number | null = startTime;
  while (cursor !== null && cursor < endTime) {
    const data = await gql(
      token,
      `query($code: String!, $fightIDs: [Int], $startTime: Float!, $endTime: Float!) {
        reportData { report(code: $code) {
          events(fightIDs: $fightIDs, startTime: $startTime, endTime: $endTime, includeResources: true, ${args}) { data nextPageTimestamp }
        } }
      }`,
      { code: target.code, fightIDs: [target.fightID], startTime: cursor, endTime },
    );
    const page: EventPage = data.reportData.report.events;
    pages.push(page);
    cursor = page.nextPageTimestamp ?? null;
  }
  return pages;
}

export async function loadAbilities(token: string, code: string): Promise<AbilityInfo[]> {
  const file = Bun.file(abilitiesPath(code));
  if (await file.exists()) return file.json();
  const abilities = await fetchAbilities(token, code);
  await Bun.write(file, JSON.stringify(abilities));
  return abilities;
}
