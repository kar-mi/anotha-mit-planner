/**
 * Merge an FFLogs damage summary (damage-taken events aggregated over the top
 * clears) into an existing timeline.
 *
 *   bun run import-damage <damage.json> --id dancing-mad-p1 [--overwrite] [--dry-run]
 *
 * Only placeholder events (or events with no damage yet) are changed, so hand
 * edits survive re-runs; --overwrite replaces those too. Placeholder events
 * with no matching damage become kind "info" / targets "none".
 */
import { relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { TimelineSchema } from "../shared/schema.ts";
import { applyDamage, DEFAULT_DAMAGE_IMPORT, type DamageOutput } from "./lib/damageImport.ts";
import { phaseLabel } from "./lib/phaseImport.ts";

const { values, positionals } = parseArgs({
  args: Bun.argv.slice(2),
  allowPositionals: true,
  options: {
    id: { type: "string" },
    overwrite: { type: "boolean", default: false },
    "dry-run": { type: "boolean", default: false },
    "min-presence": { type: "string", default: String(DEFAULT_DAMAGE_IMPORT.minPresence) },
  },
});

const input = positionals[0];
if (!input || !values.id) {
  console.error("usage: bun run import-damage <damage.json> --id <timeline-id> [--overwrite] [--dry-run] [--min-presence 0.5]");
  process.exit(1);
}

const outPath = resolve(import.meta.dir, "../data/timelines", `${values.id}.json`);
const current = TimelineSchema.safeParse(await Bun.file(outPath).json());
if (!current.success) {
  for (const i of current.error.issues) console.error(`  x ${relative(process.cwd(), outPath)} ${i.path.join(".")}: ${i.message}`);
  process.exit(1);
}

const damage = (await Bun.file(input).json()) as DamageOutput;
if (!damage.damageTaken) {
  console.error(`${input} has no role multipliers (damageTaken); make it again with \`bun run analyze --force\``);
  process.exit(1);
}
const { timeline, report } = applyDamage(current.data, damage, {
  overwrite: values.overwrite,
  minPresence: Number(values["min-presence"]),
});

const placeholders = timeline.events.filter((e) => e.placeholder).length;
const notes = (timeline.notes ?? []).filter((n) => !n.startsWith("Damage: ") && !(placeholders === 0 && n.startsWith("TODO: damage")));
notes.push(
  `Damage: median FFLogs unmitigatedAmount per hit over ${damage.logs} top clears ` +
    `(${damage.encounter.name}${damage.phase === 0 ? "," : ""} ${phaseLabel(damage.phase)}${damage.generatedAt ? `, ${damage.generatedAt}` : ""}).`,
);
timeline.notes = notes;

const checked = TimelineSchema.safeParse(timeline);
if (!checked.success) {
  for (const i of checked.error.issues) console.error(`  x ${i.path.join(".")}: ${i.message}`);
  process.exit(1);
}

const fmt = (n: number) => n.toLocaleString("en-US");
console.log(`Filled ${report.filled.length} events:`);
for (const { id, row, lowConfidence } of report.filled) {
  const e = timeline.events.find((x) => x.id === id)!;
  console.log(
    `  ${e.tSec.toFixed(1).padStart(6)}  ${id.padEnd(28)} ${`${e.kind}/${e.targets}`.padEnd(20)} ${(e.damageType ?? "-").padEnd(9)} ` +
      `${fmt(e.unmitigatedDamage!).padStart(10)}${e.tankUnmitigatedDamage ? ` (tank ${fmt(e.tankUnmitigatedDamage)})` : ""}${e.hits ? ` x${e.hits}` : ""}${e.ignoresMitigation ? " fixed" : ""}  <- ${row.abilityName} (${row.abilityGameID}) @${row.tRel}` +
      (lowConfidence ? "  [check kind/targets]" : ""),
  );
}
console.log(`Set to info (no damage measured): ${report.toInfo.length}${report.toInfo.length ? `\n  ${report.toInfo.join(", ")}` : ""}`);
console.log(`Damage taken by role (healer and caster = 1): ${JSON.stringify(damage.damageTaken)}`);
if (report.skippedHandEdited.length && JSON.stringify(current.data.defaults?.damageTaken) !== JSON.stringify(damage.damageTaken)) {
  console.warn("  ! the role multipliers changed, but the kept events below still use damage measured with the old ones");
}
if (report.skippedHandEdited.length) console.log(`Kept hand-edited (use --overwrite to replace): ${report.skippedHandEdited.join(", ")}`);
for (const r of report.unmatchedRows) {
  console.warn(`  ! unmatched damage: ${r.abilityName} (${r.abilityGameID}) @${r.tRel}s, ${r.logsPresent}/${damage.logs} logs, median ${fmt(r.unmitigated.median)} -- if manual/${values.id}.json doesn't cover it, add it there?`);
}
if (placeholders) console.warn(`  ! ${placeholders} events still have placeholder damage`);

if (values["dry-run"]) {
  console.log("(dry run: nothing written)");
} else {
  // Write our object (not the parsed copy) to keep the importer's key order.
  const { events, ...header } = timeline;
  await Bun.write(outPath, `${JSON.stringify({ ...header, events }, null, 2)}\n`);
  console.log(`Wrote ${relative(process.cwd(), outPath)}`);
}
