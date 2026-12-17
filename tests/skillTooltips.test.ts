import { describe, expect, test } from "bun:test";
import { JOB_SKILLS, ROLE_ACTIONS } from "../data/jobs/index.ts";
import { gameTooltip } from "../src/lib/skillTooltips.ts";

describe("gameTooltip", () => {
  test("every skill has in-game tooltip text", () => {
    const all = new Set([...Object.values(JOB_SKILLS).flat(), ...Object.values(ROLE_ACTIONS).flat()]);
    for (const s of all) expect(gameTooltip(s)?.length ?? 0, s.id).toBeGreaterThan(0);
  });
});
