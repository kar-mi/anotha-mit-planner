import type { Skill } from "../../shared/types.ts";
import { GROUP, mit, shieldHp } from "./effects.ts";

// Values checked against the 7.x tooltips (XIVAPI Action / ActionTransient) on 2026-12-17.

// ---------------------------------------------------------------- melee

export const MNK: Skill[] = [
  {
    id: "riddle-of-earth", job: "MNK", name: "Riddle of Earth", actionId: 7394, cooldownSec: 120, minLevel: 64,
    effects: [mit(0.2, 10, "self")],
    note: "Then a 100-potency regen once you take damage.",
  },
];

export const DRG: Skill[] = [];

export const NIN: Skill[] = [
  {
    id: "shade-shift", job: "NIN", name: "Shade Shift", actionId: 2241, cooldownSec: 120, minLevel: 2,
    effects: [shieldHp(0.2, 20, "self")],
  },
];

export const SAM: Skill[] = [
  {
    id: "tengentsu", job: "SAM", name: "Tengentsu", actionId: 36962, cooldownSec: 15, minLevel: 82,
    effects: [mit(0.1, 4, "self")],
    note: "Reduces the next hit within 4s. Being hit grants Tengentsu's Foresight (another 10% for 9s + regen), which isn't modelled.",
  },
];

export const RPR: Skill[] = [
  {
    id: "arcane-crest", job: "RPR", name: "Arcane Crest", actionId: 24404, cooldownSec: 30, minLevel: 40,
    effects: [shieldHp(0.1, 5, "self")],
  },
];

export const VPR: Skill[] = [];

// ---------------------------------------------------------------- physical ranged

export const BRD: Skill[] = [
  {
    id: "troubadour", job: "BRD", name: "Troubadour", actionId: 7405, cooldownSec: 120, minLevel: 62,
    effects: [mit(0.15, 15, "party", "all", { stackGroup: GROUP.partyRangedMit })],
    note: "Doesn't stack with Tactician or Shield Samba.",
  },
];

export const MCH: Skill[] = [
  {
    id: "tactician", job: "MCH", name: "Tactician", actionId: 16889, cooldownSec: 120, minLevel: 56,
    effects: [mit(0.15, 15, "party", "all", { stackGroup: GROUP.partyRangedMit })],
    note: "Doesn't stack with Troubadour or Shield Samba.",
  },
  {
    id: "dismantle", job: "MCH", name: "Dismantle", actionId: 2887, cooldownSec: 120, minLevel: 62,
    effects: [mit(0.1, 10, "party")],
    note: "Enemy debuff; modelled as party-wide mitigation.",
  },
];

export const DNC: Skill[] = [
  {
    id: "shield-samba", job: "DNC", name: "Shield Samba", actionId: 16012, cooldownSec: 120, minLevel: 56,
    effects: [mit(0.15, 15, "party", "all", { stackGroup: GROUP.partyRangedMit })],
    note: "Doesn't stack with Troubadour or Tactician.",
  },
  {
    id: "improvised-finish", job: "DNC", name: "Improvised Finish", actionId: 25789, cooldownSec: 120, minLevel: 80,
    effects: [shieldHp(0.1, 30, "party")],
    note: "Recast is Improvisation's. Assumes a full channel (4 stacks, 12s); the shield is 5–10% depending on the stacks built.",
  },
];

// ---------------------------------------------------------------- casters

export const BLM: Skill[] = [
  {
    id: "manaward", job: "BLM", name: "Manaward", actionId: 157, cooldownSec: 120, minLevel: 30,
    effects: [shieldHp(0.3, 20, "self")],
  },
];

export const SMN: Skill[] = [
  {
    id: "radiant-aegis", job: "SMN", name: "Radiant Aegis", actionId: 25799, cooldownSec: 60, charges: 2, minLevel: 2,
    effects: [shieldHp(0.2, 30, "self")],
  },
];

export const RDM: Skill[] = [
  {
    id: "magick-barrier", job: "RDM", name: "Magick Barrier", actionId: 25857, cooldownSec: 120, minLevel: 86,
    effects: [mit(0.1, 10, "party", "magical")],
    note: "Also +5% HP recovery from heals.",
  },
];

export const PCT: Skill[] = [
  {
    id: "tempera-coat", job: "PCT", name: "Tempera Coat", actionId: 34685, cooldownSec: 120, minLevel: 10,
    effects: [shieldHp(0.2, 10, "self")],
    note: "Recast drops by 60s if the barrier is fully absorbed (not modelled).",
  },
  {
    id: "tempera-grassa", job: "PCT", name: "Tempera Grassa", actionId: 34686, cooldownSec: 120, minLevel: 88,
    effects: [shieldHp(0.1, 10, "party")],
    note: "Used during Tempera Coat; replaces the self shield with a party shield. Tempera Coat's recast drops by 30s if it's fully absorbed (not modelled).",
  },
];
