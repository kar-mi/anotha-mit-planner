import type { Skill } from "../../shared/types.ts";
import { mit } from "./effects.ts";

export const rampart: Skill = {
  id: "rampart", name: "Rampart", cooldownSec: 90, minLevel: 8,
  effects: [mit(0.2, 20, "self")],
};

export const reprisal: Skill = {
  id: "reprisal", name: "Reprisal", cooldownSec: 60, minLevel: 22,
  effects: [mit(0.1, 15, "party")],
  note: "Enemy damage-down debuff; modelled as party-wide mitigation.",
};

export const feint: Skill = {
  id: "feint", name: "Feint", cooldownSec: 90, minLevel: 22,
  effects: [mit(0.1, 15, "party", "physical"), mit(0.05, 15, "party", "magical")],
  note: "Enemy debuff: 10% physical / 5% magical.",
};

export const addle: Skill = {
  id: "addle", name: "Addle", cooldownSec: 90, minLevel: 8,
  effects: [mit(0.1, 15, "party", "magical"), mit(0.05, 15, "party", "physical")],
  note: "Enemy debuff: 10% magical / 5% physical.",
};
