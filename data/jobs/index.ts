/**
 * Job metadata and skill tables (Dawntrail 7.x, level 100 values).
 * Only mitigation, shields, max-HP buffs and invulns are modelled; heals and regens are not.
 */
import { JOBS } from "../../shared/schema.ts";
import type { Job, Role, Skill } from "../../shared/types.ts";
import { addle, feint, rampart, reprisal } from "./roleActions.ts";
import { AST, SCH, SGE, WHM } from "./healers.ts";
import { DRK, GNB, PLD, WAR } from "./tanks.ts";
import { BLM, BRD, DNC, DRG, MCH, MNK, NIN, PCT, RDM, RPR, SAM, SMN, VPR } from "./dps.ts";

export interface JobInfo {
  job: Job;
  name: string;
  role: Role;
}

export const JOB_INFO: Record<Job, JobInfo> = {
  PLD: { job: "PLD", name: "Paladin", role: "tank" },
  WAR: { job: "WAR", name: "Warrior", role: "tank" },
  DRK: { job: "DRK", name: "Dark Knight", role: "tank" },
  GNB: { job: "GNB", name: "Gunbreaker", role: "tank" },
  WHM: { job: "WHM", name: "White Mage", role: "healer" },
  SCH: { job: "SCH", name: "Scholar", role: "healer" },
  AST: { job: "AST", name: "Astrologian", role: "healer" },
  SGE: { job: "SGE", name: "Sage", role: "healer" },
  MNK: { job: "MNK", name: "Monk", role: "melee" },
  DRG: { job: "DRG", name: "Dragoon", role: "melee" },
  NIN: { job: "NIN", name: "Ninja", role: "melee" },
  SAM: { job: "SAM", name: "Samurai", role: "melee" },
  RPR: { job: "RPR", name: "Reaper", role: "melee" },
  VPR: { job: "VPR", name: "Viper", role: "melee" },
  BRD: { job: "BRD", name: "Bard", role: "ranged" },
  MCH: { job: "MCH", name: "Machinist", role: "ranged" },
  DNC: { job: "DNC", name: "Dancer", role: "ranged" },
  BLM: { job: "BLM", name: "Black Mage", role: "caster" },
  SMN: { job: "SMN", name: "Summoner", role: "caster" },
  RDM: { job: "RDM", name: "Red Mage", role: "caster" },
  PCT: { job: "PCT", name: "Pictomancer", role: "caster" },
};

const ROLE_ACTIONS: Record<Role, Skill[]> = {
  tank: [rampart, reprisal],
  healer: [],
  melee: [feint],
  ranged: [],
  caster: [addle],
};

const JOB_SKILLS: Record<Job, Skill[]> = {
  PLD, WAR, DRK, GNB, WHM, SCH, AST, SGE, MNK, DRG, NIN, SAM, RPR, VPR, BRD, MCH, DNC, BLM, SMN, RDM, PCT,
};

/** All skills usable by a job: job actions first, then role actions. */
export const SKILLS_BY_JOB: Record<Job, Skill[]> = Object.fromEntries(
  JOBS.map((job) => [job, [...JOB_SKILLS[job], ...ROLE_ACTIONS[JOB_INFO[job].role]]]),
) as Record<Job, Skill[]>;

/** Every distinct skill, keyed by id (role actions appear once). */
export const SKILLS_BY_ID: ReadonlyMap<string, Skill> = new Map(
  Object.values(SKILLS_BY_JOB).flat().map((s) => [s.id, s]),
);

/** Skills available to a job at a given fight level. */
export function skillsFor(job: Job, level = 100): Skill[] {
  return SKILLS_BY_JOB[job].filter((s) => s.minLevel <= level);
}

/** Jobs whose skill list includes this skill (role actions -> several jobs). */
export function canUse(job: Job, skillId: string): boolean {
  return SKILLS_BY_JOB[job].some((s) => s.id === skillId);
}

export { ROLE_ACTIONS, JOB_SKILLS };
