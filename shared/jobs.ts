/** Job -> role mapping and per-role defaults. Lives in shared/ so the engine needs no data/ import. */
import type { Job, Role, Skill } from "./types.ts";

export const JOB_ROLE: Record<Job, Role> = {
  PLD: "tank", WAR: "tank", DRK: "tank", GNB: "tank",
  WHM: "healer", SCH: "healer", AST: "healer", SGE: "healer",
  MNK: "melee", DRG: "melee", NIN: "melee", SAM: "melee", RPR: "melee", VPR: "melee",
  BRD: "ranged", MCH: "ranged", DNC: "ranged",
  BLM: "caster", SMN: "caster", RDM: "caster", PCT: "caster",
};

/**
 * Rough level-100 savage-geared max HP per role. These are ESTIMATES, used when
 * a party member has no maxHp set; the UI labels them as such.
 */
export const DEFAULT_MAX_HP: Record<Role, number> = {
  tank: 300_000,
  healer: 190_000,
  melee: 200_000,
  ranged: 190_000,
  caster: 185_000,
};

/** Read-only skill lookup the engine needs; implemented by data/jobs. */
export interface SkillCatalog {
  byId: ReadonlyMap<string, Skill>;
  /** Skills a job can use (job actions + role actions), before level gating. */
  forJob(job: Job): readonly Skill[];
}
