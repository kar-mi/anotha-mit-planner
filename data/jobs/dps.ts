import type { Skill } from "../../shared/types.ts";
import { mit, shieldHp } from "./effects.ts";

// ---------------------------------------------------------------- melee

export const MNK: Skill[] = [
  {
    id: "riddle-of-earth", job: "MNK", name: "Riddle of Earth", cooldownSec: 120, minLevel: 64,
    effects: [mit(0.2, 10, "self")],
  },
];

export const DRG: Skill[] = [];

export const NIN: Skill[] = [
  {
    id: "shade-shift", job: "NIN", name: "Shade Shift", cooldownSec: 120, minLevel: 2,
    effects: [shieldHp(0.2, 20, "self")],
  },
];

export const SAM: Skill[] = [
  {
    id: "tengentsu", job: "SAM", name: "Tengentsu", cooldownSec: 15, minLevel: 82,
    effects: [mit(0.1, 4, "self")],
  },
];

export const RPR: Skill[] = [
  {
    id: "arcane-crest", job: "RPR", name: "Arcane Crest", cooldownSec: 30, minLevel: 40,
    effects: [shieldHp(0.1, 5, "self")],
  },
];

export const VPR: Skill[] = [];

// ---------------------------------------------------------------- physical ranged

export const BRD: Skill[] = [
  {
    id: "troubadour", job: "BRD", name: "Troubadour", cooldownSec: 90, minLevel: 62,
    effects: [mit(0.15, 15, "party")],
    note: "Doesn't stack with Tactician or Shield Samba (the stacking rule isn't enforced yet).",
  },
];

export const MCH: Skill[] = [
  {
    id: "tactician", job: "MCH", name: "Tactician", cooldownSec: 90, minLevel: 56,
    effects: [mit(0.15, 15, "party")],
    note: "Doesn't stack with Troubadour or Shield Samba (the stacking rule isn't enforced yet).",
  },
  {
    id: "dismantle", job: "MCH", name: "Dismantle", cooldownSec: 120, minLevel: 62,
    effects: [mit(0.1, 10, "party")],
    note: "Enemy debuff; modelled as party-wide mitigation.",
  },
];

export const DNC: Skill[] = [
  {
    id: "shield-samba", job: "DNC", name: "Shield Samba", cooldownSec: 90, minLevel: 56,
    effects: [mit(0.15, 15, "party")],
    note: "Doesn't stack with Troubadour or Tactician (the stacking rule isn't enforced yet).",
  },
  {
    id: "improvised-finish", job: "DNC", name: "Improvised Finish", cooldownSec: 120, minLevel: 80,
    effects: [shieldHp(0.1, 30, "party")],
    note: "Assumes a full channel. The shield is 5–10% depending on the stacks built.",
  },
];

// ---------------------------------------------------------------- casters

export const BLM: Skill[] = [
  {
    id: "manaward", job: "BLM", name: "Manaward", cooldownSec: 120, minLevel: 30,
    effects: [shieldHp(0.3, 20, "self")],
  },
];

export const SMN: Skill[] = [
  {
    id: "radiant-aegis", job: "SMN", name: "Radiant Aegis", cooldownSec: 60, charges: 2, minLevel: 2,
    effects: [shieldHp(0.2, 30, "self")],
  },
];

export const RDM: Skill[] = [
  {
    id: "magick-barrier", job: "RDM", name: "Magick Barrier", cooldownSec: 120, minLevel: 86,
    effects: [mit(0.1, 10, "party", "magical")],
  },
];

export const PCT: Skill[] = [
  {
    id: "tempera-coat", job: "PCT", name: "Tempera Coat", cooldownSec: 120, minLevel: 10,
    effects: [shieldHp(0.2, 10, "self")],
  },
  {
    id: "tempera-grassa", job: "PCT", name: "Tempera Grassa", cooldownSec: 120, minLevel: 88,
    effects: [shieldHp(0.1, 10, "party")],
    note: "Used during Tempera Coat; replaces the self shield with a party shield.",
  },
];
