import type { Skill } from "../../shared/types.ts";
import { invuln, maxHp, mit, shieldHp, shieldPotency } from "./effects.ts";

export const PLD: Skill[] = [
  {
    id: "guardian", job: "PLD", name: "Guardian", cooldownSec: 120, minLevel: 92,
    effects: [mit(0.4, 15, "self"), shieldHp(0.15, 15, "self")],
  },
  {
    id: "hallowed-ground", job: "PLD", name: "Hallowed Ground", cooldownSec: 420, minLevel: 50,
    effects: [invuln(10)],
  },
  {
    id: "holy-sheltron", job: "PLD", name: "Holy Sheltron", cooldownSec: 5, minLevel: 82,
    effects: [mit(0.15, 8, "self"), mit(0.15, 4, "self")],
    note: "Costs 50 Oath gauge; the cooldown here does not limit gauge use.",
  },
  {
    id: "intervention", job: "PLD", name: "Intervention", cooldownSec: 10, minLevel: 62,
    effects: [mit(0.1, 8, "target"), mit(0.1, 4, "target")],
    note: "Costs 50 Oath gauge. The extra 10% from your active Rampart/Guardian isn't modelled.",
  },
  {
    id: "divine-veil", job: "PLD", name: "Divine Veil", cooldownSec: 90, minLevel: 56,
    effects: [shieldHp(0.1, 30, "party", "caster")],
  },
  {
    id: "passage-of-arms", job: "PLD", name: "Passage of Arms", cooldownSec: 120, minLevel: 70,
    effects: [mit(0.15, 18, "party")],
    note: "Channelled for up to 18s; only protects players behind the Paladin.",
  },
];

export const WAR: Skill[] = [
  {
    id: "damnation", job: "WAR", name: "Damnation", cooldownSec: 120, minLevel: 92,
    effects: [mit(0.4, 15, "self")],
  },
  {
    id: "holmgang", job: "WAR", name: "Holmgang", cooldownSec: 240, minLevel: 42,
    effects: [invuln(10)],
    note: "HP cannot drop below 1.",
  },
  {
    id: "thrill-of-battle", job: "WAR", name: "Thrill of Battle", cooldownSec: 90, minLevel: 30,
    effects: [maxHp(0.2, 10, "self")],
  },
  {
    id: "bloodwhetting", job: "WAR", name: "Bloodwhetting", cooldownSec: 25, minLevel: 82,
    effects: [mit(0.1, 8, "self"), mit(0.1, 4, "self"), shieldPotency(400, 20, "self")],
    cooldownGroup: "bloodwhetting",
    note: "Shares a cooldown with Nascent Flash.",
  },
  {
    id: "nascent-flash", job: "WAR", name: "Nascent Flash", cooldownSec: 25, minLevel: 76,
    effects: [mit(0.1, 8, "target"), mit(0.1, 4, "target"), shieldPotency(400, 20, "target")],
    cooldownGroup: "bloodwhetting",
    note: "Shares a cooldown with Bloodwhetting.",
  },
  {
    id: "shake-it-off", job: "WAR", name: "Shake It Off", cooldownSec: 90, minLevel: 68,
    effects: [shieldHp(0.15, 30, "party")],
    note: "+2% per buff consumed isn't modelled.",
  },
];

export const DRK: Skill[] = [
  {
    id: "shadowed-vigil", job: "DRK", name: "Shadowed Vigil", cooldownSec: 120, minLevel: 92,
    effects: [mit(0.4, 15, "self")],
  },
  {
    id: "living-dead", job: "DRK", name: "Living Dead", cooldownSec: 300, minLevel: 50,
    effects: [invuln(10)],
    note: "Needs healing to full (Walking Dead) or the DRK dies.",
  },
  {
    id: "dark-mind", job: "DRK", name: "Dark Mind", cooldownSec: 60, minLevel: 45,
    effects: [mit(0.2, 10, "self", "magical")],
  },
  {
    id: "the-blackest-night", job: "DRK", name: "The Blackest Night", cooldownSec: 15, minLevel: 70,
    effects: [shieldHp(0.25, 7, "target")],
    note: "Costs 3000 MP. Can target self or an ally.",
  },
  {
    id: "oblation", job: "DRK", name: "Oblation", cooldownSec: 60, charges: 2, minLevel: 82,
    effects: [mit(0.1, 10, "target")],
  },
  {
    id: "dark-missionary", job: "DRK", name: "Dark Missionary", cooldownSec: 90, minLevel: 66,
    effects: [mit(0.1, 15, "party", "magical")],
  },
];

export const GNB: Skill[] = [
  {
    id: "great-nebula", job: "GNB", name: "Great Nebula", cooldownSec: 120, minLevel: 92,
    effects: [mit(0.4, 15, "self"), maxHp(0.2, 15, "self")],
  },
  {
    id: "superbolide", job: "GNB", name: "Superbolide", cooldownSec: 360, minLevel: 50,
    effects: [invuln(10)],
    note: "Sets HP to 1.",
  },
  {
    id: "camouflage", job: "GNB", name: "Camouflage", cooldownSec: 90, minLevel: 6,
    effects: [mit(0.1, 20, "self")],
    note: "The parry-rate bonus isn't modelled.",
  },
  {
    id: "heart-of-corundum", job: "GNB", name: "Heart of Corundum", cooldownSec: 25, minLevel: 82,
    effects: [mit(0.15, 8, "target"), mit(0.15, 4, "target")],
  },
  {
    id: "heart-of-light", job: "GNB", name: "Heart of Light", cooldownSec: 90, minLevel: 64,
    effects: [mit(0.1, 15, "party", "magical")],
  },
];
