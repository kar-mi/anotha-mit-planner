/**
 * Convert an FFLogs cast summary (enemy casts aggregated over the top clears) into
 * this app's static Timeline format and register it in data/timelines/index.json.
 *
 *   bun run import-timeline <phase.json> --id dancing-mad-p1 --name "Dancing Mad (P1)" \
 *     --boss Kefka --category dawntrail-ultimate --category-name "Dawntrail Ultimate"
 *
 * The cast summary has times and names only, so new events come out as
 * kind "info" / targets "none". Annotate kind, damageType, targets,
 * unmitigatedDamage, hits and note by hand; re-running keeps those annotations
 * for events whose id is unchanged.
 */
import { relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { TimelineIndexSchema, TimelineSchema } from "../shared/schema.ts";
import type { Timeline, TimelineEvent } from "../shared/types.ts";
import { convertPhaseTimeline, type PhaseOutput } from "./lib/phaseImport.ts";

const { values, positionals } = parseArgs({
  args: Bun.argv.slice(2),
  allowPositionals: true,
  options: {
    id: { type: "string" },
    name: { type: "string" },
    boss: { type: "string" },
    category: { type: "string" },
    "category-name": { type: "string" },
    level: { type: "string", default: "100" },
    "min-presence": { type: "string", default: "0.5" },
    "merge-window": { type: "string", default: "1.5" },
    "placeholder-damage": { type: "string" },
    "party-size": { type: "string" },
    exclude: { type: "string" },
  },
});

const input = positionals[0];
const { id, name, boss, category } = values;
if (!input || !id || !name || !boss || !category) {
  console.error(
    "usage: bun run import-timeline <phase.json> --id <slug> --name <name> --boss <boss> --category <slug>\n" +
      "         [--category-name <name>] [--level 100] [--min-presence 0.5] [--merge-window 1.5]\n" +
      "         [--party-size 4]          for light-party fights (default 8)\n" +
      "         [--exclude <id,id,...>]   ability ids to leave out (auto-attacks, repeated ground AoEs)\n" +
      "         [--placeholder-damage <n>]   stand-in damage for events with no real data",
  );
  process.exit(1);
}

const dataDir = resolve(import.meta.dir, "../data/timelines");
const outPath = resolve(dataDir, `${id}.json`);

let previous: TimelineEvent[] = [];
let previousNotes: string[] | undefined;
let previousDefaults: Timeline["defaults"];
let previousPhases: Timeline["phases"];
let previousManual: Timeline["manualEvents"];
const existing = Bun.file(outPath);
if (await existing.exists()) {
  const parsed = TimelineSchema.safeParse(await existing.json());
  if (parsed.success) {
    previous = parsed.data.events;
    previousNotes = parsed.data.notes;
    previousDefaults = parsed.data.defaults;
    previousPhases = parsed.data.phases;
    previousManual = parsed.data.manualEvents;
  }
  else console.warn(`warning: existing ${relative(process.cwd(), outPath)} is invalid; annotations not preserved`);
}

const timeline = convertPhaseTimeline(
  (await Bun.file(input).json()) as PhaseOutput,
  {
    id, name, boss, category,
    level: Number(values.level),
    minPresence: Number(values["min-presence"]),
    mergeWindowSec: Number(values["merge-window"]),
    ...(values["party-size"] === "4" ? { partySize: 4 as const } : {}),
    ...(values.exclude ? { exclude: values.exclude.split(",").map(Number) } : {}),
    generatedAt: new Date().toISOString().slice(0, 10),
    ...(values["placeholder-damage"] ? { placeholderDamage: Number(values["placeholder-damage"]) } : {}),
  },
  previous,
);
if (previousNotes) timeline.notes = previousNotes;
if (previousDefaults) timeline.defaults = previousDefaults;
if (previousPhases) timeline.phases = previousPhases;
if (previousManual) timeline.manualEvents = previousManual;
const placeholders = timeline.events.filter((e) => e.placeholder).length;
if (placeholders > 0 && !timeline.notes?.some((n) => n.startsWith("TODO: damage"))) {
  timeline.notes = [
    ...(timeline.notes ?? []),
    "TODO: damage data is placeholder. Events with placeholder: true need real kind, targets, damageType and unmitigatedDamage (median FFLogs unmitigatedAmount); remove the flag once updated.",
  ];
}

const checked = TimelineSchema.safeParse(timeline);
if (!checked.success) {
  for (const i of checked.error.issues) console.error(`  x ${i.path.join(".")}: ${i.message}`);
  process.exit(1);
}
// Key order: notes before the (long) events list so TODOs are visible at the top.
const { events, ...header } = timeline;
await Bun.write(outPath, `${JSON.stringify({ ...header, events }, null, 2)}\n`);

const indexPath = resolve(dataDir, "index.json");
const index = TimelineIndexSchema.parse(await Bun.file(indexPath).json());
let cat = index.categories.find((c) => c.id === category);
if (!cat) {
  cat = { id: category, name: values["category-name"] ?? category, timelines: [] };
  index.categories.push(cat);
}
const entry = cat.timelines.find((t) => t.id === id);
if (entry) entry.name = name;
else cat.timelines.push({ id, name });
await Bun.write(indexPath, `${JSON.stringify(index, null, 2)}\n`);

const lost = previous.filter((p) => !timeline.events.some((e) => e.id === p.id));
if (lost.length) console.warn(`warning: ${lost.length} previous events aren't in the cast data and were dropped (keep hand-made events in data/timelines/manual/${id}.json): ${lost.map((e) => e.id).join(", ")}`);

const kept = timeline.events.filter((e) => previous.some((p) => p.id === e.id && p.kind !== "info" && !p.placeholder)).length;
console.log(
  `${relative(process.cwd(), outPath)}: ${timeline.events.length} events` +
    (previous.length ? `, ${kept} annotated events preserved` : " (new)") +
    (placeholders ? `, ${placeholders} with placeholder damage` : ""),
);
