import type { Timeline, TimelineEvent } from "../../shared/types.ts";

/** One cast, aggregated over FFLogs top clears: median time from phase start and how many logs had it. */
export interface PhaseCast {
  tRel: number;
  min: number;
  max: number;
  abilityGameID: number;
  abilityName: string;
  sourceName: string;
  logsPresent: number;
}
export interface PhaseOutput {
  encounter: { encounterId: number; name: string };
  /** FFLogs phase number; 0 = the whole fight. */
  phase: number;
  logs: number;
  casts: PhaseCast[];
}

export interface ImportOptions {
  id: string;
  name: string;
  boss: string;
  category: string;
  level: number;
  /** Drop casts seen in fewer than this fraction of logs (summed across variants). */
  minPresence: number;
  /** Same-named casts within this many seconds are one event (ability variants). */
  mergeWindowSec: number;
  generatedAt: string;
  /** Ability ids to leave out (auto-attacks, repeated ground-AoE casts). */
  exclude?: readonly number[];
  /** 4 for light-party fights; omitted = 8. */
  partySize?: Timeline["partySize"];
  /**
   * If set, events without real damage data get stand-in values (raidwide,
   * party, magical, this much damage) and `placeholder: true`.
   */
  placeholderDamage?: number;
}

export const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "unknown";

/** Phase 0 means the whole fight. */
export const phaseLabel = (phase: number) => (phase === 0 ? "whole fight" : `P${phase}`);

const ANNOTATED_FIELDS = ["kind", "targets", "damageType", "unmitigatedDamage", "tankUnmitigatedDamage", "ignoresMitigation", "hits", "note", "placeholder"] as const;

/**
 * Convert an FFLogs cast summary to a Timeline. Every new event is kind "info" /
 * targets "none" for hand annotation; annotations from `previous` events with
 * the same id are carried over, while times and ability ids are refreshed.
 */
export function convertPhaseTimeline(src: PhaseOutput, opts: ImportOptions, previous: TimelineEvent[] = []): Timeline {
  const near = (a: PhaseCast, b: PhaseCast) =>
    a.abilityName === b.abilityName && Math.abs(a.tRel - b.tRel) <= opts.mergeWindowSec;

  const excluded = new Set(opts.exclude);
  const kept = src.casts
    .filter((c) => !excluded.has(c.abilityGameID))
    .filter((c) => {
      const presence = src.casts.filter((o) => near(o, c)).reduce((n, o) => n + o.logsPresent, 0);
      return presence / src.logs >= opts.minPresence;
    })
    .sort((a, b) => a.tRel - b.tRel);

  const groups: PhaseCast[][] = [];
  for (const c of kept) {
    const g = groups.find((g) => near(g[0]!, c));
    if (g) g.push(c);
    else groups.push([c]);
  }

  const prevById = new Map(previous.map((e) => [e.id, e]));
  const occurrences = new Map<string, number>();

  const events = groups.map((g): TimelineEvent => {
    const main = g.reduce((a, b) => (b.logsPresent > a.logsPresent ? b : a));
    const name = main.abilityName.trim() || `Unknown ${main.abilityGameID}`;
    const base = slugify(name);
    const n = (occurrences.get(base) ?? 0) + 1;
    occurrences.set(base, n);
    const id = `${base}-${n}`;
    const variants = [...new Set(g.map((c) => c.abilityGameID))];

    const event: TimelineEvent = {
      id,
      tSec: Math.round(Math.min(...g.map((c) => c.tRel)) * 10) / 10,
      name,
      abilityId: main.abilityGameID,
      kind: "info",
      targets: "none",
      ...(variants.length > 1 ? { note: `variants: ${variants.join(", ")}` } : {}),
    };
    const prev = prevById.get(id);
    if (prev) {
      for (const field of ANNOTATED_FIELDS) {
        if (prev[field] !== undefined) Object.assign(event, { [field]: prev[field] });
      }
    }
    if (opts.placeholderDamage !== undefined && event.unmitigatedDamage === undefined) {
      if (event.kind === "info") event.kind = "raidwide";
      if (event.targets === "none") event.targets = "party";
      event.damageType ??= "magical";
      event.unmitigatedDamage = opts.placeholderDamage;
      event.placeholder = true;
    }
    return event;
  });

  return {
    id: opts.id,
    name: opts.name,
    boss: opts.boss,
    category: opts.category,
    level: opts.level,
    ...(opts.partySize ? { partySize: opts.partySize } : {}),
    durationSec: Math.ceil(Math.max(...src.casts.map((c) => c.max), ...events.map((e) => e.tSec))),
    source: {
      logs: src.logs,
      encounterId: src.encounter.encounterId,
      generatedFrom: `FFLogs top clears, cast events (${src.encounter.name}${src.phase === 0 ? "," : ""} ${phaseLabel(src.phase)})`,
      generatedAt: opts.generatedAt,
    },
    events,
  };
}
