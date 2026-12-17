import type { Skill } from "../../shared/types.ts";
import snapshot from "../../data/jobs/_source/actions.json";

/** In-game tooltip text per Action id, from the XIVAPI snapshot (`bun run fetch-actions`). */
const ACTIONS = (snapshot as { actions: Record<string, { description: string }> }).actions;

/** The skill's in-game tooltip text, or undefined if the snapshot has none. */
export function gameTooltip(skill: Skill): string | undefined {
  if (skill.actionId === undefined) return undefined;
  return ACTIONS[String(skill.actionId)]?.description || undefined;
}
