/**
 * Build cast and damage summaries for one phase of any encounter from its top
 * speed-ranked FFLogs clears, ready for import-timeline and import-damage.
 *
 *   bun run analyze --raid "dancing mad" --phase 1 [--logs 100] [--force]
 *
 * Needs FFLogs API credentials in .env; see docs/timeline-data.md. Logs are
 * cached in .fflogs/cache, so re-runs are almost free.
 */
import { join, relative } from "node:path";
import { parseArgs } from "node:util";
import { areAbilitiesCached, isLogCached, loadAbilities, loadLog, OUT_DIR, type Log } from "./lib/fflogs/cache.ts";
import { aggregateCasts } from "./lib/fflogs/casts.ts";
import { fetchTopClears, findEncounter, getAccessToken, rateLimit, resolveAbilityNames } from "./lib/fflogs/client.ts";
import { damageEvents, summarizeDamage } from "./lib/fflogs/damage.ts";
import { mapPool } from "./lib/fflogs/stats.ts";
import type { DamageOutput } from "./lib/damageImport.ts";
import { phaseLabel, slugify, type PhaseOutput } from "./lib/phaseImport.ts";

const USAGE = `usage: bun run analyze (--raid <name> | --encounter <id>) --phase <n> [options]
  --phase 0         the whole fight, for encounters without FFLogs phases
  --logs <n>        top clears to use (default 100)
  --difficulty <n>  FFLogs difficulty id (default: the encounter's own default)
  --page <n>        ranking page to start from, 50 clears each (default 1)
  --join-dots       one row per DoT application instead of per tick
  --force           overwrite existing output`;

/** API points: fight info (2), casts, damage (often a 2nd page). Whole fights span more pages. */
const POINTS_PER_LOG = 5;
const POINTS_PER_WHOLE_FIGHT = 8;
/** Encounter lookup, rankings, ability names, final rate-limit check. */
const POINTS_FIXED = 9;

function readArgs() {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      raid: { type: "string" },
      encounter: { type: "string" },
      phase: { type: "string" },
      logs: { type: "string", default: "100" },
      difficulty: { type: "string" },
      page: { type: "string" },
      "join-dots": { type: "boolean", default: false },
      force: { type: "boolean", default: false },
    },
  });
  const int = (flag: "encounter" | "phase" | "logs" | "difficulty" | "page", min: number) => {
    const text = values[flag];
    if (text === undefined) return undefined;
    if (!/^\d+$/.test(text) || Number(text) < min) throw new Error(`--${flag} must be a whole number, ${min} or more`);
    return Number(text);
  };
  const phase = int("phase", 0);
  const encounterId = int("encounter", 1);
  if (phase === undefined) throw new Error("--phase is required");
  if (!values.raid === (encounterId === undefined)) throw new Error("pass either --raid or --encounter");
  return {
    phase, encounterId, raid: values.raid,
    logs: int("logs", 1)!, difficulty: int("difficulty", 0), page: int("page", 1),
    joinDots: values["join-dots"], force: values.force,
  };
}

async function main(args: ReturnType<typeof readArgs>) {
  const { phase } = args;
  const token = await getAccessToken();
  const before = await rateLimit(token);
  const encounter = await findEncounter(token, args);
  console.log(`${encounter.name} (${encounter.encounterId}), ${phaseLabel(phase)}`);

  const slug = `${slugify(encounter.name)}${args.difficulty === undefined ? "" : `-d${args.difficulty}`}-p${phase}`;
  const castsPath = join(OUT_DIR, `${slug}.json`);
  const damagePath = join(OUT_DIR, `${slug}-damage.json`);
  const show = (path: string) => relative(process.cwd(), path).replaceAll("\\", "/");
  for (const path of [castsPath, damagePath]) {
    if (!args.force && (await Bun.file(path).exists())) throw new Error(`${show(path)} exists; pass --force to overwrite it`);
  }

  const targets = await fetchTopClears(token, encounter.encounterId, args.logs, { difficulty: args.difficulty, startPage: args.page });
  if (targets.length === 0) throw new Error("No ranked clears found.");

  const countMissing = async <T>(items: T[], cached: (item: T) => Promise<boolean>) =>
    (await Promise.all(items.map(cached))).filter((hit) => !hit).length;
  const newLogs = await countMissing(targets, (t) => isLogCached(t, phase));
  const newReports = await countMissing([...new Set(targets.map((t) => t.code))], areAbilitiesCached);
  const estimate = POINTS_FIXED + newLogs * (phase === 0 ? POINTS_PER_WHOLE_FIGHT : POINTS_PER_LOG) + newReports;
  const remaining = Math.floor(before.limitPerHour - before.pointsSpentThisHour);
  console.log(`${targets.length} clears, ${newLogs} not cached: about ${estimate} FFLogs points, ${remaining} left this hour`);
  if (remaining < estimate) throw new Error(`Not enough FFLogs points; they reset in ${before.pointsResetIn}s.`);

  const loaded = await mapPool(targets, 4, (t) => loadLog(token, t, phase));
  const logs = loaded.filter((l): l is Log => !("skipped" in l));
  if (logs.length === 0) {
    const phases = [...new Set(loaded.flatMap((l) => ("skipped" in l ? (l.phases ?? []) : [])))].sort((a, b) => a - b);
    throw new Error(`No log has phase ${phase}. ${phases.length ? `Phases: ${phases.join(", ")}.` : "This encounter seems to have no phases; use --phase 0."}`);
  }
  if (logs.length < loaded.length) console.log(`Skipped ${loaded.length - logs.length} logs without phase ${phase}`);

  const abilities = (await mapPool([...new Set(logs.map((l) => l.target.code))], 4, (code) => loadAbilities(token, code))).flat();
  const names = await resolveAbilityNames(token, logs.flatMap((l) =>
    [...l.streams.casts.flatMap((p) => p.data), ...damageEvents(l)].map((e) => e.abilityGameID ?? 0)).filter(Boolean));

  const summary = { encounter, phase, logs: logs.length, generatedAt: new Date().toISOString().slice(0, 10) };
  const casts = { ...summary, casts: aggregateCasts(logs, names) } satisfies PhaseOutput;
  const damage = { ...summary, ...summarizeDamage(logs, names, abilities, { joinDots: args.joinDots }) } satisfies DamageOutput;

  console.table(damage.rows.filter((r) => r.logsPresent >= logs.length * 0.2).map((r) => ({
    time: r.tRel.toFixed(1),
    ability: `${r.abilityName} (${r.abilityGameID})`,
    type: r.damageType,
    logs: r.logsPresent,
    hits: r.hitsPerTarget,
    median: r.unmitigated.median,
    "p25-p75": `${r.unmitigated.p25}-${r.unmitigated.p75}`,
    suggested: `${r.suggested.kind}/${r.suggested.targets}${r.suggested.confidence === "low" ? " ?" : ""}`,
  })));
  console.log("Damage taken by role (healer and caster = 1)");
  console.table(damage.damageTaken);
  console.log("Max HP");
  console.table({ ...damage.roleHp, ...damage.jobHp });

  await Bun.write(castsPath, `${JSON.stringify(casts, null, 2)}\n`);
  await Bun.write(damagePath, `${JSON.stringify(damage, null, 2)}\n`);
  const after = await rateLimit(token);
  console.log(`Used ${(after.pointsSpentThisHour - before.pointsSpentThisHour).toFixed(1)} FFLogs points.`);
  console.log(`
Next:
  bun run import-timeline ${show(castsPath)} --id ${slug} --name "${encounter.name} (${phaseLabel(phase)})" --boss <boss> --category <category>${damage.partySize === 4 ? " --party-size 4" : ""}
  bun run import-damage ${show(damagePath)} --id ${slug} --dry-run`);
}

try {
  await main(readArgs());
} catch (e) {
  console.error(`${(e as Error).message}\n\n${USAGE}`);
  process.exit(1);
}
