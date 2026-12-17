import type { Skill } from "../../shared/types.ts";
import { invuln, maxHp, mit, mitSplit, shieldHp, shieldPotency } from "./effects.ts";

// Values checked against the 7.x tooltips (XIVAPI Action / ActionTransient) on 2026-12-17.
// Tank potency shields use the plan's *tank* potency→HP conversion.

export const PLD: Skill[] = [
  {
    id: "guardian", job: "PLD", name: "Guardian", actionId: 36920, cooldownSec: 120, minLevel: 92,
    effects: [mit(0.4, 15, "self"), shieldPotency(1000, 15, "self")],
  },
  {
    id: "hallowed-ground", job: "PLD", name: "Hallowed Ground", actionId: 30, cooldownSec: 420, minLevel: 50,
    effects: [invuln(10)],
  },
  {
    id: "holy-sheltron", job: "PLD", name: "Holy Sheltron", actionId: 25746, cooldownSec: 5, minLevel: 82,
    effects: [mit(0.15, 8, "self"), mit(0.15, 4, "self")],
    note: "Costs 50 Oath gauge; the cooldown here does not limit gauge use. 250-potency regen.",
  },
  {
    id: "intervention", job: "PLD", name: "Intervention", actionId: 7382, cooldownSec: 10, minLevel: 62,
    effects: [
      mit(0.1, 8, "target"),
      mit(0.1, 8, "target", "all", { requiresCasterActive: ["rampart", "guardian"] }),
      mit(0.1, 4, "target"),
    ],
    note: "Costs 50 Oath gauge. +10% more while your Rampart or Guardian is active when you cast it. 250-potency regen.",
  },
  {
    id: "divine-veil", job: "PLD", name: "Divine Veil", actionId: 3540, cooldownSec: 90, minLevel: 56,
    effects: [shieldHp(0.1, 30, "party", "caster")],
    note: "Also heals 400 potency.",
  },
  {
    id: "passage-of-arms", job: "PLD", name: "Passage of Arms", actionId: 7385, cooldownSec: 120, minLevel: 70,
    effects: [mit(0.15, 18, "party")],
    note: "Channelled for up to 18s; only protects players behind the Paladin.",
  },
];

export const WAR: Skill[] = [
  {
    id: "damnation", job: "WAR", name: "Damnation", actionId: 36923, cooldownSec: 120, minLevel: 92,
    effects: [mit(0.4, 15, "self")],
    note: "Then a 300-potency regen (Primeval Impulse).",
  },
  {
    id: "holmgang", job: "WAR", name: "Holmgang", actionId: 43, cooldownSec: 240, minLevel: 42,
    effects: [invuln(10)],
    note: "HP cannot drop below 1.",
  },
  {
    id: "thrill-of-battle", job: "WAR", name: "Thrill of Battle", actionId: 40, cooldownSec: 90, minLevel: 30,
    effects: [maxHp(0.2, 10, "self")],
    note: "Also +20% HP recovery from heals.",
  },
  {
    id: "bloodwhetting", job: "WAR", name: "Bloodwhetting", actionId: 25751, cooldownSec: 25, minLevel: 82,
    effects: [mit(0.1, 8, "self"), mit(0.1, 4, "self"), shieldPotency(400, 20, "self")],
    cooldownGroup: "bloodwhetting",
    note: "Shares a cooldown with Nascent Flash. Weaponskills heal 400 potency (not modelled).",
  },
  {
    id: "nascent-flash", job: "WAR", name: "Nascent Flash", actionId: 16464, cooldownSec: 25, minLevel: 76,
    effects: [mit(0.1, 8, "target"), mit(0.1, 4, "target"), shieldPotency(400, 20, "target")],
    cooldownGroup: "bloodwhetting",
    note: "Shares a cooldown with Bloodwhetting.",
  },
  {
    id: "shake-it-off", job: "WAR", name: "Shake It Off", actionId: 7388, cooldownSec: 90, minLevel: 68,
    effects: [shieldHp(0.15, 30, "party")],
    note: "+2% per Thrill / Damnation / Bloodwhetting it removes isn't modelled.",
  },
];

export const DRK: Skill[] = [
  {
    id: "shadowed-vigil", job: "DRK", name: "Shadowed Vigil", actionId: 36927, cooldownSec: 120, minLevel: 92,
    effects: [mit(0.4, 15, "self")],
    note: "Heals 1200 potency when HP drops below 50% (or when it ends).",
  },
  {
    id: "living-dead", job: "DRK", name: "Living Dead", actionId: 3638, cooldownSec: 300, minLevel: 50,
    effects: [invuln(10)],
    note: "Needs healing to full (Walking Dead) or the DRK dies.",
  },
  {
    id: "dark-mind", job: "DRK", name: "Dark Mind", actionId: 3634, cooldownSec: 60, minLevel: 45,
    effects: mitSplit(0.1, 0.2, 10, "self"),
  },
  {
    id: "the-blackest-night", job: "DRK", name: "The Blackest Night", actionId: 7393, cooldownSec: 15, minLevel: 70,
    effects: [shieldHp(0.25, 7, "target")],
    note: "Costs 3000 MP. Can target self or an ally.",
  },
  {
    id: "oblation", job: "DRK", name: "Oblation", actionId: 25754, cooldownSec: 60, charges: 2, minLevel: 82,
    effects: [mit(0.1, 10, "target")],
  },
  {
    id: "dark-missionary", job: "DRK", name: "Dark Missionary", actionId: 16471, cooldownSec: 90, minLevel: 66,
    effects: mitSplit(0.05, 0.1, 15, "party"),
  },
];

export const GNB: Skill[] = [
  {
    id: "great-nebula", job: "GNB", name: "Great Nebula", actionId: 36935, cooldownSec: 120, minLevel: 92,
    effects: [mit(0.4, 15, "self"), maxHp(0.2, 15, "self")],
  },
  {
    id: "superbolide", job: "GNB", name: "Superbolide", actionId: 16152, cooldownSec: 360, minLevel: 50,
    effects: [invuln(10)],
    note: "Drops HP by 50% of max.",
  },
  {
    id: "camouflage", job: "GNB", name: "Camouflage", actionId: 16140, cooldownSec: 90, minLevel: 6,
    effects: [mit(0.1, 20, "self")],
    note: "The parry-rate bonus isn't modelled.",
  },
  {
    id: "heart-of-corundum", job: "GNB", name: "Heart of Corundum", actionId: 25758, cooldownSec: 25, minLevel: 82,
    effects: [mit(0.15, 8, "target"), mit(0.15, 4, "target")],
    note: "Heals 900 potency when HP drops to 50% (or after 20s).",
  },
  {
    id: "heart-of-light", job: "GNB", name: "Heart of Light", actionId: 16160, cooldownSec: 90, minLevel: 64,
    effects: mitSplit(0.05, 0.1, 15, "party"),
  },
];
