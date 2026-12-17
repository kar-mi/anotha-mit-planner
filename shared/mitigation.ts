/**
 * Mitigation & damage engine (pure).
 *
 * Model, per targeted party member and per event:
 *   effectiveMaxHp = maxHp × Π(1 + maxhp buffs)
 *   mitMult        = Π(1 − pct) over active mits matching the damage type
 *                    ("all" always matches; darkness/un-typed only match "all")
 *   afterMit       = unmitigated × hits × mitMult
 *   taken          = max(0, afterMit − remaining shields)   (0 under an invuln)
 *   survives       = taken < effectiveMaxHp
 *
 * Shields are tracked across the fight in event order: a shield that absorbs
 * damage is depleted for later events within its duration. "random"-target
 * events are evaluated on every member (worst case), which also depletes
 * every member's shields: a pessimistic simplification.
 */
import { DEFAULT_MAX_HP, JOB_ROLE, type SkillCatalog } from "./jobs.ts";
import type { DamageType, Effect, PartyMember, Placement, Plan, Skill, Timeline, TimelineEvent } from "./types.ts";

// ---------------------------------------------------------------- targeting

export function maxHpOf(member: PartyMember): number {
  return member.maxHp ?? DEFAULT_MAX_HP[JOB_ROLE[member.job]];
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

/** Effects covering `slot` at time `tSec`. A window is [start, start + duration). */
export function activeEffectsAt(plan: Plan, catalog: SkillCatalog, tSec: number, slot: number): ActiveEffect[] {
  const out: ActiveEffect[] = [];
  for (const placement of plan.placements) {
    const skill = catalog.byId.get(placement.skillId);
    if (!skill) continue;
    skill.effects.forEach((effect, effectIndex) => {
      const startSec = placement.tSec;
      const endSec = startSec + effect.durationSec;
      if (tSec >= startSec && tSec < endSec && effectApplies(effect, placement, slot)) {
        out.push({ placement, skill, effect, effectIndex, startSec, endSec });
      }
    });
  }
  return out;
}

function mitMatches(mitType: "all" | "physical" | "magical", damageType: DamageType | undefined): boolean {
  if (mitType === "all") return true;
  return mitType === damageType;
}

// ---------------------------------------------------------------- hit computation

export interface MitContribution {
  skillId: string;
  skillName: string;
  casterSlot: number;
  pct: number;
}

export interface ShieldContribution {
  skillId: string;
  skillName: string;
  casterSlot: number;
  /** Shield HP left when this event lands (after earlier hits depleted it). */
  available: number;
  /** HP this event removed from the shield. */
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

/** Remaining HP per shield instance: key = `${placementId}:${effectIndex}:${slot}`. */
export type ShieldState = Map<string, number>;

const shieldKey = (a: ActiveEffect, slot: number) => `${a.placement.id}:${a.effectIndex}:${slot}`;

function shieldSize(a: ActiveEffect, plan: Plan, targetEffMaxHp: number): number {
  const e = a.effect;
  if (e.kind !== "shield") return 0;
  if (e.potency !== undefined) return e.potency * plan.settings.shieldPotencyToHp;
  const base = e.hpOf === "caster" ? maxHpOf(memberAt(plan, a.placement.slot)) : targetEffMaxHp;
  return (e.hpPct ?? 0) * base;
}

/**
 * Compute one event's damage on every targeted member. Pass a shared
 * `shieldState` (as computeTimeline does) to carry shield depletion between
 * events; omit it to evaluate the event in isolation.
 */
export function computeHit(
  event: TimelineEvent,
  plan: Plan,
  catalog: SkillCatalog,
  shieldState: ShieldState = new Map(),
): HitResult {
  const slots = targetSlots(event, plan);
  const perHit = event.unmitigatedDamage;
  if (perHit === undefined || slots.length === 0) return { event, hasDamage: false, targets: [] };

  const targets = slots.map((slot): TargetResult => {
    const member = memberAt(plan, slot);
    const active = activeEffectsAt(plan, catalog, event.tSec, slot);

    const maxHp = maxHpOf(member);
    const effectiveMaxHp = Math.round(
      active.reduce((hp, a) => (a.effect.kind === "maxhp" ? hp * (1 + a.effect.pct) : hp), maxHp),
    );

    const mitigations: MitContribution[] = [];
    let mitMult = 1;
    for (const a of active) {
      if (a.effect.kind !== "mit" || !mitMatches(a.effect.damageType, event.damageType)) continue;
      mitMult *= 1 - a.effect.pct;
      mitigations.push({ skillId: a.skill.id, skillName: a.skill.name, casterSlot: a.placement.slot, pct: a.effect.pct });
    }

    const invuln = active.some((a) => a.effect.kind === "invuln");
    const unmitigated = perHit * (event.hits ?? 1);
    const afterMit = Math.round(unmitigated * mitMult);

    // Shields soak in placement order (earliest cast first).
    let remainingDamage = invuln ? 0 : afterMit;
    const shields: ShieldContribution[] = [];
    for (const a of active.filter((a) => a.effect.kind === "shield").sort((x, y) => x.startSec - y.startSec)) {
      const key = shieldKey(a, slot);
      const available = shieldState.get(key) ?? Math.round(shieldSize(a, plan, effectiveMaxHp));
      const absorbed = Math.min(available, remainingDamage);
      remainingDamage -= absorbed;
      shieldState.set(key, available - absorbed);
      shields.push({ skillId: a.skill.id, skillName: a.skill.name, casterSlot: a.placement.slot, available, absorbed });
    }
    const shieldAbsorbed = shields.reduce((n, s) => n + s.absorbed, 0);
    const taken = remainingDamage;

    return {
      slot,
      maxHp,
      effectiveMaxHp,
      unmitigated,
      mitPct: 1 - mitMult,
      mitigations,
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
    .map((event) => computeHit(event, plan, catalog, shieldState));
}
