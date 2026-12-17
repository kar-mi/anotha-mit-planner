import type { Skill } from "../../shared/types.ts";
import { mit, mitSplit } from "./effects.ts";

// Values checked against the 7.x tooltips (XIVAPI Action / ActionTransient) on 2026-12-17.
// Enemy debuffs are modelled as party-wide mitigation. Two of the same debuff don't stack.

export const rampart: Skill = {
  id: "rampart", name: "Rampart", actionId: 7531, cooldownSec: 90, minLevel: 8,
  effects: [mit(0.2, 20, "self")],
};

export const reprisal: Skill = {
  id: "reprisal", name: "Reprisal", actionId: 7535, cooldownSec: 60, minLevel: 22,
  effects: [mit(0.1, 15, "party")],
  note: "Enemy damage-down debuff; modelled as party-wide mitigation. Doesn't stack with another tank's Reprisal.",
};

export const feint: Skill = {
  id: "feint", name: "Feint", actionId: 7549, cooldownSec: 90, minLevel: 22,
  effects: mitSplit(0.1, 0.05, 15, "party"),
  note: "Enemy debuff: 10% physical / 5% magical.",
};

export const addle: Skill = {
  id: "addle", name: "Addle", actionId: 7560, cooldownSec: 90, minLevel: 8,
  effects: mitSplit(0.05, 0.1, 15, "party"),
  note: "Enemy debuff: 10% magical / 5% physical.",
};
