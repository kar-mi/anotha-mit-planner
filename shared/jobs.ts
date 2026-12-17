/** Job -> role mapping and per-role defaults. Lives in shared/ so the engine needs no data/ import. */
import type { Job, PlanSettings, Role, Skill, TimelineDefaults } from "./types.ts";

export const JOB_ROLE: Record<Job, Role> = {
  PLD: "tank", WAR: "tank", DRK: "tank", GNB: "tank",
  WHM: "healer", SCH: "healer", AST: "healer", SGE: "healer",
  MNK: "melee", DRG: "melee", NIN: "melee", SAM: "melee", RPR: "melee", VPR: "melee",
  BRD: "ranged", MCH: "ranged", DNC: "ranged",
  BLM: "caster", SMN: "caster", RDM: "caster", PCT: "caster",
};

/**
 * Level-100 max HP per role in current best-in-slot gear (7.5x, item level 790),
 * from The Balance's BiS sets as computed by xivgear.app (food included):
 * tanks ~325.0–325.4k, melee ~226.6–227.6k, phys ranged ~226.5k,
 * casters 205.2k, WHM 205.2k. FFLogs medians over 100 Dancing Mad clears agree
 * within 0.4%. Used when neither the party member nor the
 * timeline sets a value; see data/jobs/README.md.
 */
export const DEFAULT_MAX_HP: Record<Role, number> = {
  tank: 325_000,
  healer: 205_000,
  melee: 227_000,
  ranged: 226_000,
  caster: 205_000,
};

/**
 * HP per point of shield potency in the same gear. Derived from the healing
 * formula (see data/jobs/README.md): healers ~81, tanks ~50. Estimates.
 */
export const DEFAULT_POTENCY_TO_HP = { healer: 80, tank: 50 } as const;

/** Effective numbers for one plan on one fight: plan override > timeline default > global default. */
export interface GearValues {
  maxHp: Record<Role, number>;
  shieldPotencyToHp: number;
  tankPotencyToHp: number;
}

export function resolveGear(settings?: Partial<PlanSettings>, defaults?: TimelineDefaults): GearValues {
  return {
    maxHp: { ...DEFAULT_MAX_HP, ...defaults?.maxHp },
    shieldPotencyToHp: settings?.shieldPotencyToHp ?? defaults?.shieldPotencyToHp ?? DEFAULT_POTENCY_TO_HP.healer,
    tankPotencyToHp: settings?.tankPotencyToHp ?? defaults?.tankPotencyToHp ?? DEFAULT_POTENCY_TO_HP.tank,
  };
}

/**
 * Always-on role traits that reduce damage taken. They aren't placeable skills;
 * the engine applies them to every hit on that role and lists them in the
 * breakdown. Tank Mastery (trait 317–320): "Reduces damage taken by 20%", level 1.
 */
export const ROLE_TRAIT_MIT: Partial<Record<Role, { id: string; name: string; pct: number }>> = {
  tank: { id: "tank-mastery", name: "Tank Mastery", pct: 0.2 },
};

/** Read-only skill lookup the engine needs; implemented by data/jobs. */
export interface SkillCatalog {
  byId: ReadonlyMap<string, Skill>;
  /** Skills a job can use (job actions + role actions), before level gating. */
  forJob(job: Job): readonly Skill[];
}
