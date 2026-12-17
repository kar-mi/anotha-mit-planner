import { describe, expect, test } from "bun:test";
import { JOBS, SkillSchema } from "../shared/schema.ts";
import { JOB_INFO, JOB_SKILLS, ROLE_ACTIONS, SKILLS_BY_ID, SKILLS_BY_JOB, canUse, skillsFor } from "../data/jobs/index.ts";

const allSkills = [...Object.values(JOB_SKILLS).flat(), ...Object.values(ROLE_ACTIONS).flat()];

describe("job data", () => {
  test("every skill matches SkillSchema", () => {
    for (const skill of allSkills) {
      const r = SkillSchema.safeParse(skill);
      if (!r.success) throw new Error(`${skill.id}: ${r.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
    }
  });

  test("skill ids are globally unique", () => {
    const ids = new Set<string>();
    const dupes = new Set<string>();
    for (const s of new Set(allSkills)) (ids.has(s.id) ? dupes : ids).add(s.id);
    expect([...dupes]).toEqual([]);
  });

  test("every job has info and a skill list; job skills belong to their job", () => {
    for (const job of JOBS) {
      expect(JOB_INFO[job].job).toBe(job);
      expect(SKILLS_BY_JOB[job]).toBeArray();
      for (const s of JOB_SKILLS[job]) expect(s.job).toBe(job);
    }
  });

  test("role actions have no job and are shared by the whole role", () => {
    for (const s of Object.values(ROLE_ACTIONS).flat()) expect(s.job).toBeUndefined();
    expect(canUse("PLD", "reprisal") && canUse("GNB", "reprisal")).toBe(true);
    expect(canUse("WHM", "reprisal")).toBe(false);
    expect(canUse("MNK", "feint") && canUse("PCT", "addle")).toBe(true);
  });

  test("every tank has Rampart, Reprisal, a 40% and an invuln", () => {
    for (const job of JOBS.filter((j) => JOB_INFO[j].role === "tank")) {
      const skills = SKILLS_BY_JOB[job];
      const ids = skills.map((s) => s.id);
      expect(ids).toContain("rampart");
      expect(ids).toContain("reprisal");
      expect(skills.some((s) => s.effects.some((e) => e.kind === "mit" && e.pct === 0.4 && e.target === "self"))).toBe(true);
      expect(skills.some((s) => s.effects.some((e) => e.kind === "invuln"))).toBe(true);
    }
  });

  test("level gating", () => {
    expect(skillsFor("PLD", 90).map((s) => s.id)).not.toContain("guardian");
    expect(skillsFor("PLD", 100).map((s) => s.id)).toContain("guardian");
  });

  test("lookup by id", () => {
    expect(SKILLS_BY_ID.get("reprisal")?.cooldownSec).toBe(60);
    expect(SKILLS_BY_ID.get("holos")?.effects).toHaveLength(2);
  });
});
