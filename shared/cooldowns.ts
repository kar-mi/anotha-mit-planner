/**
 * Placement validation (pure): job/level/bounds checks plus recast and charge
 * simulation, including shared recast groups (Skill.cooldownGroup).
 *
 * Charges follow FFXIV rules: a skill with N charges and recast C regains one
 * charge every C seconds, one at a time, while below N.
 */
import type { SkillCatalog } from "./jobs.ts";
import type { Placement, Plan, Skill, Timeline } from "./types.ts";

export interface ChargeUse {
  tSec: number;
  /** False when no charge was available at tSec. */
  ok: boolean;
  /** Charges left right after this use (0 when !ok). */
  chargesAfter: number;
  /** When the next charge becomes available, if one is recharging. */
  nextChargeAt?: number;
}

/**
 * Simulate charges over use times (any order; evaluated sorted). A failed use
 * consumes nothing, so one bad placement doesn't cascade into later ones.
 */
export function simulateCharges(times: readonly number[], cooldownSec: number, maxCharges = 1): ChargeUse[] {
  const EPS = 1e-6;
  let charges = maxCharges;
  let rechargeStart: number | null = null;
  return [...times]
    .sort((a, b) => a - b)
    .map((t) => {
      while (rechargeStart !== null && t + EPS >= rechargeStart + cooldownSec) {
        charges++;
        rechargeStart = charges < maxCharges ? rechargeStart + cooldownSec : null;
      }
      if (charges < 1) {
        return { tSec: t, ok: false, chargesAfter: 0, nextChargeAt: rechargeStart! + cooldownSec };
      }
      charges--;
      rechargeStart ??= t;
      return { tSec: t, ok: true, chargesAfter: charges, nextChargeAt: rechargeStart + cooldownSec };
    });
}

export type ViolationCode = "unknown-skill" | "wrong-job" | "level" | "bounds" | "target" | "cooldown";

export interface Violation {
  placementId: string;
  code: ViolationCode;
  message: string;
}

export interface ValidationContext {
  plan: Plan;
  timeline: Pick<Timeline, "level" | "durationSec">;
  catalog: SkillCatalog;
}

const recastKey = (skill: Skill) => skill.cooldownGroup ?? skill.id;

function fmt(t: number): string {
  const sign = t < 0 ? "-" : "";
  const abs = Math.abs(t);
  const m = Math.floor(abs / 60);
  const s = (abs % 60).toFixed(1).padStart(4, "0");
  return `${sign}${m}:${s}`;
}

/** Checks that don't depend on other placements. */
function checkSingle(p: Placement, ctx: ValidationContext): Violation[] {
  const { plan, timeline, catalog } = ctx;
  const v = (code: ViolationCode, message: string): Violation => ({ placementId: p.id, code, message });
  const skill = catalog.byId.get(p.skillId);
  if (!skill) return [v("unknown-skill", `Unknown skill "${p.skillId}"`)];

  const out: Violation[] = [];
  const member = plan.party.find((m) => m.slot === p.slot);
  if (!member || !catalog.forJob(member.job).some((s) => s.id === skill.id)) {
    out.push(v("wrong-job", `${member?.job ?? "Nobody"} in slot ${p.slot + 1} can't use ${skill.name}`));
  }
  if (skill.minLevel > timeline.level) {
    out.push(v("level", `${skill.name} needs level ${skill.minLevel} (fight is level ${timeline.level})`));
  }
  if (p.tSec < -plan.settings.prepullSec || p.tSec > timeline.durationSec) {
    out.push(v("bounds", `${skill.name} at ${fmt(p.tSec)} is outside the fight (${fmt(-plan.settings.prepullSec)} to ${fmt(timeline.durationSec)})`));
  }
  if (p.targetSlot !== undefined && !skill.effects.some((e) => e.target === "target")) {
    out.push(v("target", `${skill.name} can't be given a target`));
  }
  return out;
}

/** Recast/charge violations for every placement in the plan. */
function checkRecasts(ctx: ValidationContext): Violation[] {
  const { plan, catalog } = ctx;
  const groups = new Map<string, { placement: Placement; skill: Skill }[]>();
  for (const placement of plan.placements) {
    const skill = catalog.byId.get(placement.skillId);
    if (!skill) continue;
    const key = `${placement.slot}|${recastKey(skill)}`;
    const list = groups.get(key) ?? [];
    list.push({ placement, skill });
    groups.set(key, list);
  }

  const out: Violation[] = [];
  for (const uses of groups.values()) {
    if (uses.length < 2) continue;
    uses.sort((a, b) => a.placement.tSec - b.placement.tSec || a.placement.id.localeCompare(b.placement.id));
    const { cooldownSec, charges = 1 } = uses[0]!.skill;
    const sim = simulateCharges(uses.map((u) => u.placement.tSec), cooldownSec, charges);
    sim.forEach((r, i) => {
      if (r.ok) return;
      const { placement, skill } = uses[i]!;
      out.push({
        placementId: placement.id,
        code: "cooldown",
        message: `${skill.name} at ${fmt(r.tSec)} is still recasting (ready at ${fmt(r.nextChargeAt!)})`,
      });
    });
  }
  return out;
}

/** All violations in a plan (e.g. after loading a shared plan). */
export function validatePlan(ctx: ValidationContext): Violation[] {
  return [...ctx.plan.placements.flatMap((p) => checkSingle(p, ctx)), ...checkRecasts(ctx)];
}

/**
 * Violations caused by adding (or moving, if the id already exists) one
 * placement. Includes existing placements that the new one would invalidate.
 */
export function validatePlacement(candidate: Placement, ctx: ValidationContext): Violation[] {
  const before = new Set(validatePlan(ctx).map((v) => `${v.placementId}|${v.code}|${v.message}`));
  const plan: Plan = {
    ...ctx.plan,
    placements: [...ctx.plan.placements.filter((p) => p.id !== candidate.id), candidate],
  };
  return validatePlan({ ...ctx, plan }).filter(
    (v) => v.placementId === candidate.id || !before.has(`${v.placementId}|${v.code}|${v.message}`),
  );
}

/**
 * Intervals [start, end) in which a skill has no charge available for a slot,
 * for drawing cooldown bars. Uses only valid placements.
 */
export function unavailableWindows(plan: Plan, catalog: SkillCatalog, slot: number, skillId: string): [number, number][] {
  const skill = catalog.byId.get(skillId);
  if (!skill) return [];
  const key = recastKey(skill);
  const times = plan.placements
    .filter((p) => p.slot === slot && catalog.byId.get(p.skillId) && recastKey(catalog.byId.get(p.skillId)!) === key)
    .map((p) => p.tSec);
  return simulateCharges(times, skill.cooldownSec, skill.charges ?? 1)
    .filter((r) => r.ok && r.chargesAfter === 0)
    .map((r) => [r.tSec, r.nextChargeAt!] as [number, number]);
}
