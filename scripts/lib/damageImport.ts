import { TANK_TARGETS } from "../../shared/mitigation.ts";
import type { DamageType, EventKind, Timeline, TimelineDefaults, TimelineEvent } from "../../shared/types.ts";
import { slugify } from "./phaseImport.ts";

export type DamageTaken = NonNullable<TimelineDefaults["damageTaken"]>;

/** One damaging ability instance, aggregated over FFLogs top clears (damage-taken events). */
export interface DamageRow {
  tRel: number;
  abilityGameID: number;
  abilityName: string;
  damageType: DamageType | "unknown";
  logsPresent: number;
  hitsPerTarget: number;
  unmitigated: { median: number; n: number };
  /** Median on tanks, as measured (n = samples). */
  tankMedian?: number;
  tankN?: number;
  /** Median on everyone else, converted to what a healer or caster takes. */
  baseMedian?: number;
  baseN?: number;
  /** Fixed damage (some DoTs): mitigation doesn't reduce it. */
  ignoresMitigation?: true;
  suggested: { kind: EventKind; targets: TimelineEvent["targets"]; confidence: "high" | "low" };
}
export interface DamageOutput {
  encounter: { encounterId: number; name: string };
  phase: number;
  logs: number;
  generatedAt?: string;
  /** Damage each role takes relative to healers and casters; baseMedian was converted with these. */
  damageTaken: DamageTaken;
  rows: DamageRow[];
}

export interface DamageImportOptions {
  /** Also replace damage on events without `placeholder: true` (hand-annotated). */
  overwrite: boolean;
  /** A match must be present (summed across variant rows) in at least this fraction of logs. */
  minPresence: number;
  /** Damage may land this long before / after the event's cast time. */
  windowBeforeSec: number;
  windowAfterSec: number;
  /** Variant rows (other ids of the same event) within this many seconds of the main row are pooled. */
  variantWindowSec: number;
}

export const DEFAULT_DAMAGE_IMPORT: DamageImportOptions = {
  overwrite: false,
  minPresence: 0.5,
  windowBeforeSec: 3,
  windowAfterSec: 15,
  variantWindowSec: 1.5,
};

export interface DamageImportReport {
  filled: { id: string; row: DamageRow; lowConfidence: boolean }[];
  toInfo: string[];
  skippedHandEdited: string[];
  /** Damaging rows, common enough to matter, that matched no event. */
  unmatchedRows: DamageRow[];
}

/** With fewer tank samples than this (a tank clipped by a spread), the tank multiplier is used instead. */
const MIN_TANK_SAMPLES = 10;

/** Mean of the rows' medians, weighted by samples. */
function pooled(parts: { median?: number; n?: number }[]): { value?: number; n: number } {
  const known = parts.filter((p) => p.median !== undefined && p.n);
  const n = known.reduce((s, p) => s + p.n!, 0);
  return n ? { value: Math.round(known.reduce((s, p) => s + p.median! * p.n!, 0) / n), n } : { n: 0 };
}

const DAMAGE_FIELDS = ["damageType", "unmitigatedDamage", "tankUnmitigatedDamage", "ignoresMitigation", "hits", "placeholder"] as const;

/** Ability ids an event stands for: its own plus any listed in a `variants: a, b` note. */
export function eventAbilityIds(event: TimelineEvent): Set<number> {
  const ids = new Set<number>();
  if (event.abilityId !== undefined) ids.add(event.abilityId);
  const m = event.note?.match(/variants:\s*([\d,\s]+)/);
  if (m) for (const s of m[1]!.split(",")) if (s.trim()) ids.add(Number(s));
  return ids;
}

/**
 * Fill kind / targets / damageType / unmitigatedDamage / hits from measured
 * damage rows. Events are matched by ability id (incl. variants) first, then by
 * name, within a time window around the cast; each row is used once. Events
 * that are placeholders (or have no damage yet) are updated; hand-annotated
 * events are left alone unless `overwrite`. Placeholder events with no
 * matching damage become info events. The role multipliers go in the timeline's
 * `defaults.damageTaken`.
 */
export function applyDamage(
  timeline: Timeline,
  damage: DamageOutput,
  options: Partial<DamageImportOptions> = {},
): { timeline: Timeline; report: DamageImportReport } {
  const opts = { ...DEFAULT_DAMAGE_IMPORT, ...options };
  const used = new Set<DamageRow>();
  const matches = new Map<string, DamageRow[]>();
  const events = [...timeline.events].sort((a, b) => a.tSec - b.tSec);

  const inWindow = (e: TimelineEvent, r: DamageRow) =>
    r.tRel >= e.tSec - opts.windowBeforeSec && r.tRel <= e.tSec + opts.windowAfterSec;

  const tryMatch = (e: TimelineEvent, byId: boolean) => {
    const ids = eventAbilityIds(e);
    const name = slugify(e.name);
    const candidates = damage.rows.filter(
      (r) => !used.has(r) && inWindow(e, r) && (byId ? ids.has(r.abilityGameID) : slugify(r.abilityName) === name),
    );
    if (candidates.length === 0) return;
    const main = candidates.reduce((best, r) => {
      const d = Math.abs(r.tRel - e.tSec) - Math.abs(best.tRel - e.tSec);
      return d < 0 || (d === 0 && r.logsPresent > best.logsPresent) ? r : best;
    });
    // Variant rows: same mechanic split across ability ids (e.g. mirrored versions).
    const group = candidates.filter(
      (r) => Math.abs(r.tRel - main.tRel) <= opts.variantWindowSec && (r === main || ids.has(r.abilityGameID)),
    );
    const presence = group.reduce((n, r) => n + r.logsPresent, 0);
    if (presence / damage.logs < opts.minPresence) return;
    for (const r of group) used.add(r);
    matches.set(e.id, group.sort((a, b) => b.logsPresent - a.logsPresent));
  };
  for (const e of events) tryMatch(e, true);
  for (const e of events) if (!matches.has(e.id)) tryMatch(e, false);

  const report: DamageImportReport = { filled: [], toInfo: [], skippedHandEdited: [], unmatchedRows: [] };
  const out = timeline.events.map((original): TimelineEvent => {
    const editable = opts.overwrite || original.placeholder === true || original.unmitigatedDamage === undefined;
    const group = matches.get(original.id);
    if (!editable) {
      if (group) report.skippedHandEdited.push(original.id);
      return original;
    }
    const event: TimelineEvent = { ...original };
    for (const f of DAMAGE_FIELDS) delete event[f];

    const main = group?.[0];
    if (!main || main.suggested.kind === "info" || main.unmitigated.n === 0) {
      // Nothing measurable: hand-set kinds on non-placeholder events survive, placeholders become info.
      if (original.placeholder || opts.overwrite || original.kind === "info") {
        event.kind = "info";
        event.targets = "none";
        report.toInfo.push(original.id);
        return event;
      }
      return original;
    }
    event.kind = main.suggested.kind;
    event.targets = main.suggested.targets;
    if (main.damageType !== "unknown") event.damageType = main.damageType;
    const all = pooled(group!.map((r) => r.unmitigated)).value!;
    const tank = pooled(group!.map((r) => ({ median: r.tankMedian, n: r.tankN })));
    const others = pooled(group!.map((r) => ({ median: r.baseMedian, n: r.baseN })));
    if (TANK_TARGETS.has(event.targets)) event.unmitigatedDamage = tank.value ?? all;
    else {
      event.unmitigatedDamage = others.value ?? all;
      if (others.value !== undefined && tank.value !== undefined && tank.n >= MIN_TANK_SAMPLES) event.tankUnmitigatedDamage = tank.value;
    }
    if (main.ignoresMitigation) event.ignoresMitigation = true;
    if (main.hitsPerTarget > 1) event.hits = main.hitsPerTarget;
    report.filled.push({ id: original.id, row: main, lowConfidence: main.suggested.confidence === "low" });
    return orderKeys(event);
  });

  report.unmatchedRows = damage.rows.filter(
    (r) => !used.has(r) && r.suggested.kind !== "info" && r.logsPresent / damage.logs >= opts.minPresence,
  );
  const defaults = { ...timeline.defaults, damageTaken: damage.damageTaken };
  return { timeline: { ...timeline, defaults, events: out }, report };
}

/** Same key order import-timeline (phaseImport.ts) writes, so the two tools round-trip without churn. */
function orderKeys(e: TimelineEvent): TimelineEvent {
  const { id, tSec, name, abilityId, kind, targets, note, damageType, unmitigatedDamage, tankUnmitigatedDamage, ignoresMitigation, hits, ...rest } = e;
  return Object.fromEntries(
    Object.entries({ id, tSec, name, abilityId, kind, targets, note, damageType, unmitigatedDamage, tankUnmitigatedDamage, ignoresMitigation, hits, ...rest })
      .filter(([, v]) => v !== undefined),
  ) as unknown as TimelineEvent;
}
