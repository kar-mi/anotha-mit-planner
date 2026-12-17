import { PARTY_SIZE, PLAN_VERSION } from "../shared/schema.ts";
import type { Plan, Timeline } from "../shared/types.ts";

export function makeTimeline(overrides: Partial<Timeline> = {}): Timeline {
  return {
    id: "test-fight",
    name: "Test Fight",
    boss: "Test Boss",
    category: "test",
    level: 100,
    durationSec: 300,
    events: [
      { id: "raidwide-1", tSec: 10, name: "Raidwide", kind: "raidwide", damageType: "magical", targets: "party", unmitigatedDamage: 120000 },
      { id: "buster-1", tSec: 30, name: "Buster", kind: "tankbuster", damageType: "physical", targets: "mt", unmitigatedDamage: 300000 },
    ],
    ...overrides,
  };
}

export function makePlan(overrides: Partial<Plan> = {}): Plan {
  const jobs = ["PLD", "WAR", "WHM", "SCH", "MNK", "DRG", "BRD", "BLM"] as const;
  return {
    version: PLAN_VERSION,
    timelineId: "test-fight",
    party: Array.from({ length: PARTY_SIZE }, (_, slot) => ({ slot, job: jobs[slot]! })),
    placements: [],
    settings: { prepullSec: 10, shieldPotencyToHp: 50, tankPotencyToHp: 25 },
    ...overrides,
  };
}
