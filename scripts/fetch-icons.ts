/**
 * `bun run fetch-icons`: download each skill's icon (40px PNG) from XIVAPI into
 * data/icons/<skill-id>.png, using the icon paths in the actions snapshot
 * (run `bun run fetch-actions` first). Existing files are kept unless --force.
 *
 * Icons are © SQUARE ENIX; they're used as fan-site assets, like the rest of
 * the community tools.
 */
import { SKILLS_BY_ID } from "../data/jobs/index.ts";
import { mapLimit, readSnapshot, XIVAPI } from "./lib/xivapi.ts";

const ICON_DIR = `${import.meta.dir}/../data/icons`;
const force = process.argv.includes("--force");
const snapshot = await readSnapshot();

const jobs = [...SKILLS_BY_ID.values()].filter((s) => s.icon && s.actionId);
let fetched = 0;
await mapLimit(jobs, 4, async (skill) => {
  const out = Bun.file(`${ICON_DIR}/${skill.icon}`);
  if (!force && (await out.exists())) return;
  const action = snapshot.actions[String(skill.actionId)];
  if (!action) throw new Error(`${skill.id}: action ${skill.actionId} isn't in the snapshot`);
  const path = action.icon.replace("_hr1.tex", ".tex");
  const res = await fetch(`${XIVAPI}/asset?path=${encodeURIComponent(path)}&format=png`);
  if (!res.ok || res.headers.get("content-type") !== "image/png") throw new Error(`${skill.id}: icon HTTP ${res.status}`);
  await Bun.write(out, await res.arrayBuffer());
  fetched++;
});
console.log(`Icons: ${fetched} downloaded, ${jobs.length - fetched} already present (data/icons/)`);
