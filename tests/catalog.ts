/** A small synthetic skill catalog so engine tests don't depend on real job values. */
import type { SkillCatalog } from "../shared/jobs.ts";
import type { Job, Skill } from "../shared/types.ts";

export const S = {
  wall: { id: "wall", job: "PLD", name: "Wall", cooldownSec: 120, minLevel: 50, effects: [{ kind: "mit", pct: 0.4, damageType: "all", target: "self", durationSec: 15 }] },
  rep: { id: "rep", name: "Rep", cooldownSec: 60, minLevel: 22, effects: [{ kind: "mit", pct: 0.1, damageType: "all", target: "party", durationSec: 15 }] },
  magic10: { id: "magic10", job: "WHM", name: "Magic10", cooldownSec: 90, minLevel: 1, effects: [{ kind: "mit", pct: 0.1, damageType: "magical", target: "party", durationSec: 15 }] },
  phys10: { id: "phys10", job: "WHM", name: "Phys10", cooldownSec: 90, minLevel: 1, effects: [{ kind: "mit", pct: 0.1, damageType: "physical", target: "party", durationSec: 15 }] },
  veil: { id: "veil", job: "PLD", name: "Veil", cooldownSec: 90, minLevel: 56, effects: [{ kind: "shield", hpPct: 0.1, hpOf: "caster", target: "party", durationSec: 30 }] },
  bubble: { id: "bubble", job: "WHM", name: "Bubble", cooldownSec: 30, charges: 2, minLevel: 66, effects: [{ kind: "shield", potency: 500, target: "target", durationSec: 15 }] },
  hpup: { id: "hpup", job: "PLD", name: "HpUp", cooldownSec: 90, minLevel: 30, effects: [{ kind: "maxhp", pct: 0.2, target: "self", durationSec: 10 }] },
  invuln: { id: "invuln", job: "PLD", name: "Invuln", cooldownSec: 420, minLevel: 50, effects: [{ kind: "invuln", target: "self", durationSec: 10 }] },
  cdA: { id: "cd-a", job: "PLD", name: "CdA", cooldownSec: 25, minLevel: 1, cooldownGroup: "shared", effects: [{ kind: "mit", pct: 0.1, damageType: "all", target: "self", durationSec: 8 }] },
  cdB: { id: "cd-b", job: "PLD", name: "CdB", cooldownSec: 25, minLevel: 1, cooldownGroup: "shared", effects: [{ kind: "mit", pct: 0.1, damageType: "all", target: "target", durationSec: 8 }] },
  troub: { id: "troub", job: "BRD", name: "Troub", cooldownSec: 120, minLevel: 1, effects: [{ kind: "mit", pct: 0.15, damageType: "all", target: "party", durationSec: 15, stackGroup: "prm" }] },
  tact10: { id: "tact10", job: "BRD", name: "Tact10", cooldownSec: 120, minLevel: 1, effects: [{ kind: "mit", pct: 0.1, damageType: "all", target: "party", durationSec: 15, stackGroup: "prm" }] },
  galv: { id: "galv", job: "SCH", name: "Galv", gcd: true, cooldownSec: 2.5, minLevel: 1, effects: [{ kind: "shield", potency: 100, target: "target", durationSec: 30, stackGroup: "galv" }] },
  eprog: { id: "eprog", job: "SCH", name: "EProg", gcd: true, cooldownSec: 2.5, minLevel: 1, effects: [{ kind: "shield", potency: 200, target: "party", durationSec: 30, stackGroup: "galv" }] },
  haima: { id: "haima", job: "SCH", name: "Haima", cooldownSec: 120, minLevel: 1, effects: [{ kind: "shield", potency: 100, stacks: 2, target: "target", durationSec: 15 }] },
  tankShield: { id: "tank-shield", job: "PLD", name: "TankShield", cooldownSec: 25, minLevel: 1, effects: [{ kind: "shield", potency: 100, target: "self", durationSec: 20 }] },
  interv: {
    id: "interv", job: "PLD", name: "Interv", cooldownSec: 10, minLevel: 1,
    effects: [
      { kind: "mit", pct: 0.1, damageType: "all", target: "target", durationSec: 8 },
      { kind: "mit", pct: 0.1, damageType: "all", target: "target", durationSec: 8, requiresCasterActive: ["wall"] },
    ],
  },
  lv100: { id: "lv100", job: "PLD", name: "Lv100", cooldownSec: 60, minLevel: 100, effects: [{ kind: "mit", pct: 0.1, damageType: "all", target: "self", durationSec: 5 }] },
} satisfies Record<string, Skill>;

const all: Skill[] = Object.values(S);

export const testCatalog: SkillCatalog = {
  byId: new Map(all.map((s) => [s.id, s])),
  forJob: (job: Job) =>
    all.filter((s) => s.job === job || (s.job === undefined && ["PLD", "WAR", "DRK", "GNB"].includes(job))),
};
