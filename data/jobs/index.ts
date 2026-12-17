/**
 * Job metadata and skill tables (Dawntrail 7.x, level 100 values).
 * Only mitigation, shields (oGCD and GCD), max-HP buffs and invulns are modelled; heals and regens are not.
 */
import { JOB_ROLE, type SkillCatalog } from "../../shared/jobs.ts";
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

const JOB_NAMES: Record<Job, string> = {
  PLD: "Paladin", WAR: "Warrior", DRK: "Dark Knight", GNB: "Gunbreaker",
  WHM: "White Mage", SCH: "Scholar", AST: "Astrologian", SGE: "Sage",
  MNK: "Monk", DRG: "Dragoon", NIN: "Ninja", SAM: "Samurai", RPR: "Reaper", VPR: "Viper",
  BRD: "Bard", MCH: "Machinist", DNC: "Dancer",
  BLM: "Black Mage", SMN: "Summoner", RDM: "Red Mage", PCT: "Pictomancer",
};

export const JOB_INFO: Record<Job, JobInfo> = Object.fromEntries(
  JOBS.map((job) => [job, { job, name: JOB_NAMES[job], role: JOB_ROLE[job] }]),
) as Record<Job, JobInfo>;

/** Skills with a game action get `<id>.png` from data/icons (downloaded by `bun run fetch-icons`). */
const withIcon = (s: Skill): Skill => (s.actionId && !s.icon ? { ...s, icon: `${s.id}.png` } : s);
const withIcons = (list: Skill[]) => list.map(withIcon);

const ROLE_ACTIONS: Record<Role, Skill[]> = {
  tank: withIcons([rampart, reprisal]),
  healer: [],
  melee: withIcons([feint]),
  ranged: [],
  caster: withIcons([addle]),
};

const JOB_SKILLS: Record<Job, Skill[]> = Object.fromEntries(
  Object.entries({ PLD, WAR, DRK, GNB, WHM, SCH, AST, SGE, MNK, DRG, NIN, SAM, RPR, VPR, BRD, MCH, DNC, BLM, SMN, RDM, PCT }).map(
    ([job, list]) => [job, withIcons(list)],
  ),
) as Record<Job, Skill[]>;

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

/** The catalog the shared engine consumes. */
export const CATALOG: SkillCatalog = {
  byId: SKILLS_BY_ID,
  forJob: (job) => SKILLS_BY_JOB[job],
};

export { ROLE_ACTIONS, JOB_SKILLS };
