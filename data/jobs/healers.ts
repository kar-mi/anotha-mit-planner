import type { Skill } from "../../shared/types.ts";
import { mit, shieldPotency } from "./effects.ts";

export const WHM: Skill[] = [
  {
    id: "temperance", job: "WHM", name: "Temperance", cooldownSec: 120, minLevel: 80,
    effects: [mit(0.1, 20, "party")],
  },
  {
    id: "divine-caress", job: "WHM", name: "Divine Caress", cooldownSec: 120, minLevel: 100,
    effects: [shieldPotency(400, 10, "party")],
    note: "Usable after Temperance.",
  },
  {
    id: "aquaveil", job: "WHM", name: "Aquaveil", cooldownSec: 60, minLevel: 86,
    effects: [mit(0.15, 8, "target")],
  },
  {
    id: "divine-benison", job: "WHM", name: "Divine Benison", cooldownSec: 30, charges: 2, minLevel: 66,
    effects: [shieldPotency(500, 15, "target")],
  },
];

export const SCH: Skill[] = [
  {
    id: "sacred-soil", job: "SCH", name: "Sacred Soil", cooldownSec: 30, minLevel: 50,
    effects: [mit(0.1, 15, "party")],
    note: "Costs 1 Aetherflow stack. Only works for players standing in it.",
  },
  {
    id: "expedient", job: "SCH", name: "Expedient", cooldownSec: 120, minLevel: 90,
    effects: [mit(0.1, 20, "party")],
  },
  {
    id: "fey-illumination", job: "SCH", name: "Fey Illumination", cooldownSec: 120, minLevel: 40,
    effects: [mit(0.05, 20, "party", "magical")],
  },
];

export const AST: Skill[] = [
  {
    id: "collective-unconscious", job: "AST", name: "Collective Unconscious", cooldownSec: 60, minLevel: 58,
    effects: [mit(0.1, 5, "party")],
    note: "Channelled; the 10% lasts 5s after the channel ends.",
  },
  {
    id: "sun-sign", job: "AST", name: "Sun Sign", cooldownSec: 120, minLevel: 100,
    effects: [mit(0.1, 15, "party")],
    note: "Usable after Neutral Sect.",
  },
  {
    id: "exaltation", job: "AST", name: "Exaltation", cooldownSec: 60, minLevel: 86,
    effects: [mit(0.1, 8, "target")],
  },
  {
    id: "celestial-intersection", job: "AST", name: "Celestial Intersection", cooldownSec: 30, charges: 2, minLevel: 74,
    effects: [shieldPotency(400, 30, "target")],
  },
];

export const SGE: Skill[] = [
  {
    id: "kerachole", job: "SGE", name: "Kerachole", cooldownSec: 30, minLevel: 50,
    effects: [mit(0.1, 15, "party")],
    note: "Costs 1 Addersgall. Shares a recast with Taurochole (not enforced).",
  },
  {
    id: "taurochole", job: "SGE", name: "Taurochole", cooldownSec: 45, minLevel: 62,
    effects: [mit(0.1, 15, "target")],
    note: "Costs 1 Addersgall.",
  },
  {
    id: "holos", job: "SGE", name: "Holos", cooldownSec: 120, minLevel: 76,
    effects: [mit(0.1, 20, "party"), shieldPotency(300, 30, "party")],
  },
  {
    id: "panhaima", job: "SGE", name: "Panhaima", cooldownSec: 120, minLevel: 80,
    effects: [shieldPotency(200, 15, "party")],
    note: "Modelled as one 200-potency shield; it actually refreshes up to 5 times.",
  },
  {
    id: "haima", job: "SGE", name: "Haima", cooldownSec: 120, minLevel: 70,
    effects: [shieldPotency(300, 15, "target")],
    note: "Modelled as one 300-potency shield; it actually refreshes up to 5 times.",
  },
];
