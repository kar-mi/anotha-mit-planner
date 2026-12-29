/**
 * Mitigation & damage engine (pure).
 *
 * Model, per targeted party member and per event:
 *   effectiveMaxHp = maxHp × Π(1 + maxhp buffs)
 *   mitMult        = Π(1 − pct) over active mits matching the damage type
 *                    ("all" always matches; darkness/un-typed only match "all")
 *   unmitigated    = the event's damage for this member's role (see unmitigatedFor)
 *   afterMit       = unmitigated × hits × mitMult
 *   taken          = max(0, afterMit − remaining shields)   (0 under an invuln)
 *   survives       = taken < effectiveMaxHp
 *
 * Roles: FFLogs' unmitigatedAmount already has Tank Mastery and armor taken off,
 * so neither is applied again. Events store what a healer or caster takes; the
 * timeline's defaults.damageTaken scales it for the other roles, and events can
 * carry a separate tank value (tankUnmitigatedDamage).
 *
 * Stacking: effects in one stack group (Effect.stackGroup, else the effect
 * itself) don't stack on a target. Mits and max-HP buffs keep the strongest;
 * a newer shield overwrites an older one.
 *
 * Shields are tracked across the fight in event order: a shield that absorbs
 * damage is depleted for later events within its duration. Multi-hit events
 * are absorbed hit by hit (so Haima-style stacks refresh between hits).
 * "random"-target events are evaluated on every member (worst case), which
 * also depletes every member's shields: a pessimistic simplification.
 */
import { JOB_ROLE, resolveGear, type GearValues, type SkillCatalog } from "./jobs.ts";
import type { DamageType, Effect, PartyMember, Placement, Plan, Role, Skill, Timeline, TimelineDefaults, TimelineEvent } from "./types.ts";

// ---------------------------------------------------------------- targeting

/** Events with these targets hit only tanks, so their unmitigatedDamage is the tank's. */
export const TANK_TARGETS: ReadonlySet<TimelineEvent["targets"]> = new Set(["mt", "ot", "tanks"]);

/** Max HP of a member: their own value, else the role default (timeline > global). */
export function maxHpOf(member: PartyMember, gear: GearValues = resolveGear()): number {
  return member.maxHp ?? gear.maxHp[JOB_ROLE[member.job]];
}

export function memberAt(plan: Plan, slot: number): PartyMember {
  const m = plan.party.find((p) => p.slot === slot);
  if (!m) throw new Error(`no party member in slot ${slot}`);
  return m;
}

/** Tank slots in slot order: [MT, OT]. */
export function tankSlots(plan: Plan): number[] {
  return plan.party
    .filter((m) => JOB_ROLE[m.job] === "tank")
    .map((m) => m.slot)
    .sort((a, b) => a - b);
}

/**
 * Which party slots an event hits. "random" is evaluated for every member
 * (any of them could be picked), so the worst case is visible.
 */
export function targetSlots(event: TimelineEvent, plan: Plan): number[] {
  const all = plan.party.map((m) => m.slot).sort((a, b) => a - b);
  const tanks = tankSlots(plan);
  switch (event.targets) {
    case "party":
    case "random":
      return all;
    case "tanks":
      return tanks;
    case "mt":
      return tanks.slice(0, 1);
    case "ot":
      return tanks.slice(1, 2);
    case "none":
      return [];
  }
}

// ---------------------------------------------------------------- active effects

export interface ActiveEffect {
  placement: Placement;
  skill: Skill;
  effect: Effect;
  /** Index of the effect within skill.effects (identifies a shield instance). */
  effectIndex: number;
  startSec: number;
  endSec: number;
}

function effectApplies(effect: Effect, placement: Placement, slot: number): boolean {
  switch (effect.target) {
    case "party":
      return true;
    case "self":
      return placement.slot === slot;
    case "target":
      return (placement.targetSlot ?? placement.slot) === slot;
  }
}

/** Effects in one stack group don't stack on a target. */
export function stackKey(skill: Skill, effectIndex: number): string {
  return skill.effects[effectIndex]?.stackGroup ?? `${skill.id}:${effectIndex}`;
}

/**
 * Whether the caster of `placement` had one of `skillIds` active on themselves
 * when it was cast (for conditional effects such as Intervention's bonus).
 */
function casterHasActive(plan: Plan, catalog: SkillCatalog, placement: Placement, skillIds: readonly string[]): boolean {
  const t = placement.tSec;
  return plan.placements.some((p) => {
    if (p.id === placement.id || p.slot !== placement.slot || !skillIds.includes(p.skillId)) return false;
    const skill = catalog.byId.get(p.skillId);
    return !!skill?.effects.some((e) => effectApplies(e, p, placement.slot) && t >= p.tSec && t < p.tSec + e.durationSec);
  });
}

/** Every effect instance that covers `slot` at some point, ignoring overwrites. */
function instancesFor(plan: Plan, catalog: SkillCatalog, slot: number): ActiveEffect[] {
  const out: ActiveEffect[] = [];
  for (const placement of plan.placements) {
    const skill = catalog.byId.get(placement.skillId);
    if (!skill) continue;
    skill.effects.forEach((effect, effectIndex) => {
      if (!effectApplies(effect, placement, slot)) return;
      if (effect.requiresCasterActive && !casterHasActive(plan, catalog, placement, effect.requiresCasterActive)) return;
      out.push({ placement, skill, effect, effectIndex, startSec: placement.tSec, endSec: placement.tSec + effect.durationSec });
    });
  }
  return out;
}

/**
 * Effects covering `slot` at time `tSec`. A window is [start, start + duration).
 * A shield ends early when a newer shield of the same stack group lands on the
 * same target (it is overwritten). Stacking between mits is resolved later.
 */
export function activeEffectsAt(plan: Plan, catalog: SkillCatalog, tSec: number, slot: number): ActiveEffect[] {
  const all = instancesFor(plan, catalog, slot);
  return all.filter((a) => {
    if (tSec < a.startSec || tSec >= a.endSec) return false;
    if (a.effect.kind !== "shield") return true;
    const key = stackKey(a.skill, a.effectIndex);
    return !all.some(
      (b) =>
        b !== a &&
        b.effect.kind === "shield" &&
        stackKey(b.skill, b.effectIndex) === key &&
        (b.startSec > a.startSec || (b.startSec === a.startSec && b.placement.id > a.placement.id)) &&
        b.startSec <= tSec,
    );
  });
}

function mitMatches(mitType: "all" | "physical" | "magical", damageType: DamageType | undefined): boolean {
  if (mitType === "all") return true;
  return mitType === damageType;
}

/** Strongest of each stack group (ties: earliest cast). Returns [kept, suppressed with the winner]. */
function strongestPerGroup(active: ActiveEffect[], value: (a: ActiveEffect) => number): [ActiveEffect[], [ActiveEffect, ActiveEffect][]] {
  const best = new Map<string, ActiveEffect>();
  for (const a of active) {
    const key = stackKey(a.skill, a.effectIndex);
    const cur = best.get(key);
    if (!cur || value(a) > value(cur) || (value(a) === value(cur) && a.startSec < cur.startSec)) best.set(key, a);
  }
  const kept = active.filter((a) => best.get(stackKey(a.skill, a.effectIndex)) === a);
  const suppressed = active
    .filter((a) => best.get(stackKey(a.skill, a.effectIndex)) !== a)
    .map((a): [ActiveEffect, ActiveEffect] => [a, best.get(stackKey(a.skill, a.effectIndex))!]);
  return [kept, suppressed];
}

// ---------------------------------------------------------------- hit computation

export interface MitContribution {
  skillId: string;
  skillName: string;
  casterSlot: number;
  pct: number;
}

/** A mit that was active but didn't count because a stronger one in its group did. */
export interface SuppressedMit extends MitContribution {
  byName: string;
}

export interface ShieldContribution {
  skillId: string;
  skillName: string;
  casterSlot: number;
  /** Shield HP left when this event lands (after earlier hits depleted it). */
  available: number;
  /** HP this event removed from the shield (including refreshed stacks). */
  absorbed: number;
}

export interface TargetResult {
  slot: number;
  maxHp: number;
  /** maxHp including max-HP buffs. */
  effectiveMaxHp: number;
  /** Total unmitigated damage (per-hit × hits). */
  unmitigated: number;
  /** Combined mitigation, 0..1 (1 − Π(1 − pct)). */
  mitPct: number;
  mitigations: MitContribution[];
  /** Mits that didn't stack (e.g. Tactician under Troubadour). */
  suppressed: SuppressedMit[];
  afterMit: number;
  shields: ShieldContribution[];
  shieldAbsorbed: number;
  invuln: boolean;
  taken: number;
  survives: boolean;
  /** HP left as a fraction of effectiveMaxHp, assuming full HP before the hit. */
  hpRemainingPct: number;
}

export interface HitResult {
  event: TimelineEvent;
  /** False for events with no damage data or no targets. */
  hasDamage: boolean;
  targets: TargetResult[];
  /** Target with the least HP remaining (undefined when no targets). */
  worst?: TargetResult;
}

/** Shield HP left (and refresh stacks left) per shield instance: key = `${placementId}:${effectIndex}:${slot}`. */
export type ShieldState = Map<string, { hp: number; stacks: number }>;

const shieldKey = (a: ActiveEffect, slot: number) => `${a.placement.id}:${a.effectIndex}:${slot}`;

function shieldSize(a: ActiveEffect, plan: Plan, gear: GearValues, targetEffMaxHp: number): number {
  const e = a.effect;
  if (e.kind !== "shield") return 0;
  const caster = memberAt(plan, a.placement.slot);
  if (e.potency !== undefined) {
    const perPotency = JOB_ROLE[caster.job] === "tank" ? gear.tankPotencyToHp : gear.shieldPotencyToHp;
    return e.potency * perPotency;
  }
  const base = e.hpOf === "caster" ? maxHpOf(caster, gear) : targetEffMaxHp;
  return (e.hpPct ?? 0) * base;
}

/** One hit's damage on a role, before mitigation. */
export function unmitigatedFor(event: TimelineEvent, role: Role, defaults?: TimelineDefaults): number {
  const base = event.unmitigatedDamage ?? 0;
  if (role === "tank") {
    if (event.tankUnmitigatedDamage !== undefined) return event.tankUnmitigatedDamage;
    if (TANK_TARGETS.has(event.targets)) return base; // already the tank's value
  }
  // Fixed damage ignores armor too; darkness has no measured multipliers.
  if (event.ignoresMitigation || role === "healer" || role === "caster") return base;
  if (event.damageType !== "physical" && event.damageType !== "magical") return base;
  return Math.round(base * (defaults?.damageTaken?.[event.damageType]?.[role] ?? 1));
}

/**
 * Compute one event's damage on every targeted member. Pass a shared
 * `shieldState` (as computeTimeline does) to carry shield depletion between
 * events; omit it to evaluate the event in isolation. `defaults` are the
 * timeline's gear defaults (max HP, damage taken per role, potency conversion).
 */
export function computeHit(
  event: TimelineEvent,
  plan: Plan,
  catalog: SkillCatalog,
  shieldState: ShieldState = new Map(),
  defaults?: TimelineDefaults,
): HitResult {
  const slots = targetSlots(event, plan);
  if (event.unmitigatedDamage === undefined || slots.length === 0) return { event, hasDamage: false, targets: [] };
  const gear = resolveGear(plan.settings, defaults);

  const targets = slots.map((slot): TargetResult => {
    const member = memberAt(plan, slot);
    const active = activeEffectsAt(plan, catalog, event.tSec, slot);

    const maxHp = maxHpOf(member, gear);
    const [hpBuffs] = strongestPerGroup(
      active.filter((a) => a.effect.kind === "maxhp"),
      (a) => (a.effect.kind === "maxhp" ? a.effect.pct : 0),
    );
    const effectiveMaxHp = Math.round(hpBuffs.reduce((hp, a) => (a.effect.kind === "maxhp" ? hp * (1 + a.effect.pct) : hp), maxHp));

    const matching = active.filter((a) => a.effect.kind === "mit" && !event.ignoresMitigation && mitMatches(a.effect.damageType, event.damageType));
    const pctOf = (a: ActiveEffect) => (a.effect.kind === "mit" ? a.effect.pct : 0);
    const [mits, losers] = strongestPerGroup(matching, pctOf);
    const contribution = (a: ActiveEffect): MitContribution => ({
      skillId: a.skill.id, skillName: a.skill.name, casterSlot: a.placement.slot, pct: pctOf(a),
    });
    const mitigations = mits.map(contribution);
    const suppressed = losers.map(([a, by]) => ({ ...contribution(a), byName: by.skill.name }));
    const mitMult = mitigations.reduce((m, c) => m * (1 - c.pct), 1);

    const invuln = active.some((a) => a.effect.kind === "invuln");
    const hits = event.hits ?? 1;
    const unmitigated = unmitigatedFor(event, JOB_ROLE[member.job], defaults) * hits;
    const afterMit = Math.round(unmitigated * mitMult);

    // Shields soak in placement order (earliest cast first), one hit at a time.
    const shieldList = active.filter((a) => a.effect.kind === "shield").sort((x, y) => x.startSec - y.startSec);
    const shields: ShieldContribution[] = shieldList.map((a) => {
      const full = Math.round(shieldSize(a, plan, gear, effectiveMaxHp));
      const key = shieldKey(a, slot);
      if (!shieldState.has(key)) shieldState.set(key, { hp: full, stacks: a.effect.kind === "shield" ? (a.effect.stacks ?? 0) : 0 });
      return { skillId: a.skill.id, skillName: a.skill.name, casterSlot: a.placement.slot, available: shieldState.get(key)!.hp, absorbed: 0 };
    });

    let taken = 0;
    if (!invuln) {
      for (let h = 0; h < hits; h++) {
        // Spread rounding so the hits sum exactly to afterMit.
        let remaining = Math.round((afterMit * (h + 1)) / hits) - Math.round((afterMit * h) / hits);
        shieldList.forEach((a, i) => {
          const state = shieldState.get(shieldKey(a, slot))!;
          const absorbed = Math.min(state.hp, remaining);
          remaining -= absorbed;
          state.hp -= absorbed;
          shields[i]!.absorbed += absorbed;
          // A fully absorbed stacked shield (Haima) comes back after the hit.
          if (state.hp === 0 && absorbed > 0 && state.stacks > 0) {
            state.stacks--;
            state.hp = Math.round(shieldSize(a, plan, gear, effectiveMaxHp));
          }
        });
        taken += remaining;
      }
    }
    const shieldAbsorbed = shields.reduce((n, s) => n + s.absorbed, 0);

    return {
      slot,
      maxHp,
      effectiveMaxHp,
      unmitigated,
      mitPct: 1 - mitMult,
      mitigations,
      suppressed,
      afterMit,
      shields,
      shieldAbsorbed,
      invuln,
      taken,
      survives: taken < effectiveMaxHp,
      hpRemainingPct: Math.max(0, (effectiveMaxHp - taken) / effectiveMaxHp),
    };
  });

  const worst = targets.reduce<TargetResult | undefined>(
    (w, t) => (w === undefined || t.hpRemainingPct < w.hpRemainingPct ? t : w),
    undefined,
  );
  return { event, hasDamage: true, targets, worst };
}

/** Evaluate every event of a timeline in order, carrying shield depletion forward. */
export function computeTimeline(timeline: Timeline, plan: Plan, catalog: SkillCatalog): HitResult[] {
  const shieldState: ShieldState = new Map();
  return [...timeline.events]
    .sort((a, b) => a.tSec - b.tSec)
    .map((event) => computeHit(event, plan, catalog, shieldState, timeline.defaults));
}
