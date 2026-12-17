/**
 * `bun run fetch-actions`: snapshot every skill's game Action row (name, level,
 * recast, charges, icon, tooltip) from XIVAPI into data/jobs/_source/actions.json.
 *
 * Re-run after a patch; `git diff` on the snapshot shows what changed, and
 * `bun run audit` checks the skill tables against it.
 */
import { SKILLS_BY_ID } from "../data/jobs/index.ts";
import { fetchAction, mapLimit, SNAPSHOT_PATH, type Snapshot } from "./lib/xivapi.ts";

const ids = [...new Set([...SKILLS_BY_ID.values()].flatMap((s) => (s.actionId ? [s.actionId] : [])))].sort((a, b) => a - b);
const missing = [...SKILLS_BY_ID.values()].filter((s) => !s.actionId).map((s) => s.id);
if (missing.length) console.warn(`Skills without actionId (skipped): ${missing.join(", ")}`);

const rows = await mapLimit(ids, 4, async (id) => ({ id, ...(await fetchAction(id)) }));
const snapshot: Snapshot = {
  fetchedAt: new Date().toISOString().slice(0, 10),
  gameVersion: rows[0]?.version ?? "unknown",
  actions: Object.fromEntries(rows.map((r) => [String(r.id), r.action])),
};
await Bun.write(SNAPSHOT_PATH, `${JSON.stringify(snapshot, null, 2)}\n`);
console.log(`Wrote ${rows.length} actions (game data ${snapshot.gameVersion}) to data/jobs/_source/actions.json`);
