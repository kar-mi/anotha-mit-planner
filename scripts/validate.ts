/** `bun run validate`: check all static data (timelines + job skills) against the shared schemas. */
import { SkillSchema } from "../shared/schema.ts";
import { JOB_SKILLS, ROLE_ACTIONS } from "../data/jobs/index.ts";
import { validateTimelinesDir } from "./lib/validateData.ts";

const { errors, warnings } = await validateTimelinesDir(`${import.meta.dir}/../data/timelines`);

const skills = new Set([...Object.values(JOB_SKILLS).flat(), ...Object.values(ROLE_ACTIONS).flat()]);
const seen = new Set<string>();
for (const skill of skills) {
  const r = SkillSchema.safeParse(skill);
  if (!r.success) errors.push(...r.error.issues.map((i) => `data/jobs ${skill.id}: ${i.path.join(".")}: ${i.message}`));
  if (seen.has(skill.id)) errors.push(`data/jobs: duplicate skill id "${skill.id}"`);
  seen.add(skill.id);
}

for (const w of warnings) console.warn(`  ! ${w}`);
if (errors.length > 0) {
  for (const e of errors) console.error(`  x ${e}`);
  console.error(`\n${errors.length} problem(s) in data/`);
  process.exit(1);
}
console.log(`data OK: ${skills.size} skills${warnings.length ? `, ${warnings.length} warning(s)` : ""}`);
