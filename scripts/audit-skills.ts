/**
 * `bun run audit`: check the skill tables in data/jobs against the game-data
 * snapshot (data/jobs/_source/actions.json, from `bun run fetch-actions`).
 *
 * Checked for every skill:
 *   - name, level, recast and charges match the Action row;
 *   - every mit %, shield % / potency and duration appears in the tooltip text.
 * Intentional differences are listed in EXPECTED below, with the reason.
 * `--verbose` also prints each tooltip for a manual read.
 */
import { SKILLS_BY_ID } from "../data/jobs/index.ts";
import type { Skill } from "../shared/types.ts";
import { readSnapshot } from "./lib/xivapi.ts";

type Check = "name" | "level" | "recast" | "charges" | "numbers";

/** Known, intentional differences from the raw Action row. */
const EXPECTED: Record<string, Partial<Record<Check, string>>> = {
  "divine-caress": { recast: "usable once per Temperance; modelled with Temperance's 120s" },
  "sun-sign": { recast: "usable once per Neutral Sect; modelled with its 120s" },
  "the-bole": { recast: "one card per Umbral Draw; draws alternate every 60s" },
  "the-spire": { recast: "one card per Astral Draw; draws alternate every 60s" },
  "improvised-finish": { recast: "follows Improvisation (120s)", numbers: "4-stack shield of 10%; tooltip lists each stack count" },
  "tempera-grassa": { recast: "needs Tempera Coat (120s)" },
  "aspected-benefic-ns": {
    name: "Neutral Sect variant of Aspected Benefic",
    level: "needs Neutral Sect (level 80)",
    numbers: "barrier = 250% of a 250-potency heal, from Neutral Sect's tooltip",
  },
  "helios-conjunction-ns": {
    name: "Neutral Sect variant of Helios Conjunction",
    level: "needs Neutral Sect (level 80) and Helios Conjunction (96)",
    numbers: "barrier = 125% of a 250-potency heal, from Neutral Sect's tooltip",
  },
  "adloquium": { numbers: "barrier = 180% of a 300-potency heal" },
  "concitation": { numbers: "barrier = 180% of a 200-potency heal" },
  "manifestation": { numbers: "barrier = 180% of a 360-potency heal" },
  "accession": { numbers: "barrier = 180% of a 240-potency heal" },
  "deployment-tactics": { numbers: "spreads a 540-potency Adloquium Galvanize" },
  "eukrasian-diagnosis": { numbers: "barrier = 180% of a 300-potency heal" },
  "eukrasian-prognosis-ii": { numbers: "barrier = 360% of a 100-potency heal" },
  "celestial-intersection": { numbers: "barrier = 200% of a 200-potency heal" },
  "consolation": { numbers: "barrier = the 250-potency heal" },
  "holos": { numbers: "barrier = the 300-potency heal" },
  "passage-of-arms": { numbers: 'tooltip says "suffer 85%" of damage' },
  "sacred-soil": { numbers: 'tooltip says "suffer 90%" of damage' },
};

const fmt = (n: number) => n.toLocaleString("en-US");

/** Tooltip mentions of each modelled number; returns the ones that are missing. */
function missingNumbers(skill: Skill, text: string): string[] {
  const missing: string[] = [];
  const has = (s: string) => text.includes(s);
  for (const e of skill.effects) {
    if (!has(`${e.durationSec}s`)) missing.push(`${e.durationSec}s`);
    if (e.kind === "mit" || e.kind === "maxhp") {
      const pct = `${Math.round(e.pct * 100)}%`;
      if (!has(pct)) missing.push(pct);
    } else if (e.kind === "shield") {
      if (e.potency !== undefined && !has(fmt(e.potency))) missing.push(`${e.potency} potency`);
      if (e.hpPct !== undefined && !has(`${Math.round(e.hpPct * 100)}%`)) missing.push(`${Math.round(e.hpPct * 100)}%`);
      if (e.stacks !== undefined && !has(`${e.stacks} stacks`)) missing.push(`${e.stacks} stacks`);
    }
  }
  return missing;
}

const verbose = process.argv.includes("--verbose");
const snapshot = await readSnapshot();
const problems: string[] = [];
let checked = 0;

for (const skill of SKILLS_BY_ID.values()) {
  const expected = EXPECTED[skill.id] ?? {};
  const report = (check: Check, msg: string) => {
    if (!expected[check]) problems.push(`${skill.id}: ${msg}`);
  };
  if (!skill.actionId) {
    problems.push(`${skill.id}: no actionId`);
    continue;
  }
  const a = snapshot.actions[String(skill.actionId)];
  if (!a) {
    problems.push(`${skill.id}: action ${skill.actionId} isn't in the snapshot (run \`bun run fetch-actions\`)`);
    continue;
  }
  checked++;
  if (a.name.toLowerCase() !== skill.name.toLowerCase()) report("name", `name "${skill.name}" vs game "${a.name}"`);
  if (a.level !== skill.minLevel) report("level", `minLevel ${skill.minLevel} vs game ${a.level}`);
  if (a.recastSec !== skill.cooldownSec) report("recast", `cooldownSec ${skill.cooldownSec} vs game ${a.recastSec}`);
  if (a.charges !== (skill.charges ?? 1)) report("charges", `charges ${skill.charges ?? 1} vs game ${a.charges}`);
  const missing = missingNumbers(skill, a.description);
  if (missing.length) report("numbers", `not in the tooltip: ${missing.join(", ")}`);
  if (verbose) console.log(`\n## ${skill.name} (${skill.actionId})\n${a.description}`);
}

for (const id of Object.keys(EXPECTED)) {
  if (!SKILLS_BY_ID.has(id)) problems.push(`EXPECTED lists unknown skill "${id}"`);
}

if (problems.length) {
  for (const p of problems) console.error(`  x ${p}`);
  console.error(`\n${problems.length} mismatch(es) against game data ${snapshot.gameVersion} (${snapshot.fetchedAt})`);
  process.exit(1);
}
console.log(`audit OK: ${checked} skills match game data ${snapshot.gameVersion} (${snapshot.fetchedAt})`);
