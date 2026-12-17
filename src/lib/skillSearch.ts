import { JOBS } from "../../shared/schema.ts";
import type { Job, Role, Skill } from "../../shared/types.ts";
import { JOB_INFO, JOB_SKILLS, ROLE_ACTIONS } from "../../data/jobs/index.ts";
import { effectSummary } from "./format.ts";
import { gameTooltip } from "./skillTooltips.ts";

export interface CatalogEntry {
  skill: Skill;
  /** Jobs that can use it (several for a role action). */
  jobs: Job[];
  /** Set for role actions shared by a whole role. */
  role?: Role;
  /** Lower-case text the search matches against. */
  haystack: string;
}

function entry(skill: Skill, jobs: Job[], role?: Role): CatalogEntry {
  const text = [
    skill.name,
    ...jobs.flatMap((j) => [j, JOB_INFO[j].name]),
    role ? `${role} role action` : JOB_INFO[jobs[0]!].role,
    gameTooltip(skill),
    ...skill.effects.map(effectSummary),
    skill.note,
    skill.gcd ? "gcd" : "ogcd",
  ];
  return { skill, jobs, role, haystack: text.filter(Boolean).join("\n").toLowerCase() };
}

/** Every modelled skill once: each job's own skills in job order, its role's actions after the role's last job. */
export const CATALOG_ENTRIES: readonly CatalogEntry[] = (() => {
  const out: CatalogEntry[] = [];
  JOBS.forEach((job, i) => {
    for (const s of JOB_SKILLS[job]) out.push(entry(s, [job]));
    const role = JOB_INFO[job].role;
    const next = JOBS[i + 1];
    if (next && JOB_INFO[next].role === role) return;
    const roleJobs = JOBS.filter((j) => JOB_INFO[j].role === role);
    for (const s of ROLE_ACTIONS[role]) out.push(entry(s, roleJobs, role));
  });
  return out;
})();

/** Entries in `role` (or all) whose text contains every whitespace-separated term of `query`. */
export function searchCatalog(query: string, role: Role | "all" = "all", entries = CATALOG_ENTRIES): CatalogEntry[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter(
    (e) =>
      (role === "all" || JOB_INFO[e.jobs[0]!].role === role) && terms.every((t) => e.haystack.includes(t)),
  );
}
