import type { Skill } from "../../shared/types.ts";
import { GROUP, maxHp, mit, shieldPotency } from "./effects.ts";

// Values checked against the 7.x tooltips (XIVAPI Action / ActionTransient) on 2026-12-17.
// GCD shields are "heal potency × barrier %", e.g. Adloquium 300 × 180% = 540 potency.

export const WHM: Skill[] = [
  {
    id: "temperance", job: "WHM", name: "Temperance", actionId: 16536, cooldownSec: 120, minLevel: 80,
    effects: [mit(0.1, 20, "party")],
    note: "Also +20% healing magic potency.",
  },
  {
    id: "divine-caress", job: "WHM", name: "Divine Caress", actionId: 37011, cooldownSec: 120, minLevel: 100,
    effects: [shieldPotency(400, 10, "party")],
    note: "Usable once per Temperance (within 30s). Leaves a 200-potency regen when the barrier ends.",
  },
  {
    id: "plenary-indulgence", job: "WHM", name: "Plenary Indulgence", actionId: 7433, cooldownSec: 60, minLevel: 70,
    effects: [mit(0.1, 10, "party")],
    note: "Confession also adds a 200-potency heal to Medica / Cure III / Rapture.",
  },
  {
    id: "aquaveil", job: "WHM", name: "Aquaveil", actionId: 25861, cooldownSec: 60, minLevel: 86,
    effects: [mit(0.15, 8, "target")],
  },
  {
    id: "divine-benison", job: "WHM", name: "Divine Benison", actionId: 7432, cooldownSec: 30, charges: 2, minLevel: 66,
    effects: [shieldPotency(500, 15, "target")],
  },
];

export const SCH: Skill[] = [
  {
    id: "sacred-soil", job: "SCH", name: "Sacred Soil", actionId: 188, cooldownSec: 30, minLevel: 50,
    effects: [mit(0.1, 15, "party")],
    note: "Costs 1 Aetherflow stack. Only works for players standing in it. 100-potency regen.",
  },
  {
    id: "expedient", job: "SCH", name: "Expedient", actionId: 25868, cooldownSec: 120, minLevel: 90,
    effects: [mit(0.1, 20, "party")],
  },
  {
    id: "fey-illumination", job: "SCH", name: "Fey Illumination", actionId: 16538, cooldownSec: 120, minLevel: 40,
    effects: [mit(0.05, 20, "party", "magical")],
    note: "Also +10% healing magic potency.",
  },
  {
    id: "protraction", job: "SCH", name: "Protraction", actionId: 25867, cooldownSec: 60, minLevel: 86,
    effects: [maxHp(0.1, 10, "target")],
    note: "Also +10% HP recovery from heals.",
  },
  {
    id: "consolation", job: "SCH", name: "Consolation", actionId: 16546, cooldownSec: 30, charges: 2, minLevel: 80,
    effects: [shieldPotency(250, 30, "party")],
    note: "Only while Seraph is out (Summon Seraph: 120s recast, 22s). Heals 250 potency and shields the same amount.",
  },
  {
    id: "deployment-tactics", job: "SCH", name: "Deployment Tactics", actionId: 3585, cooldownSec: 120, minLevel: 56,
    effects: [shieldPotency(540, 30, "party", { stackGroup: GROUP.galvanize })],
    note: "Spreads an Adloquium's Galvanize: place it right after an Adloquium. Assumes a non-crit Adloquium (540 potency); the spread shield expires with the original.",
  },
  {
    id: "adloquium", job: "SCH", name: "Adloquium", actionId: 185, gcd: true, cooldownSec: 2.5, minLevel: 30,
    effects: [shieldPotency(540, 30, "target", { stackGroup: GROUP.galvanize })],
    note: "GCD. 300-potency heal + Galvanize (180%). A crit (or Recitation) adds Catalyze for another 540, which isn't modelled. Doesn't stack with Sage's Eukrasian shields.",
  },
  {
    id: "concitation", job: "SCH", name: "Concitation", actionId: 37013, gcd: true, cooldownSec: 2.5, minLevel: 96,
    effects: [shieldPotency(360, 30, "party", { stackGroup: GROUP.galvanize })],
    note: "GCD. 200-potency heal + Galvanize (180%). Below level 96 this is Succor (160% = 320). Doesn't stack with Sage's Eukrasian shields.",
  },
  {
    id: "manifestation", job: "SCH", name: "Manifestation", actionId: 37015, gcd: true, cooldownSec: 2.5, minLevel: 100,
    effects: [shieldPotency(648, 30, "target", { stackGroup: GROUP.galvanize })],
    note: "GCD, only during Seraphism (180s recast, 20s). 360-potency heal + Galvanize (180%).",
  },
  {
    id: "accession", job: "SCH", name: "Accession", actionId: 37016, gcd: true, cooldownSec: 2.5, minLevel: 100,
    effects: [shieldPotency(432, 30, "party", { stackGroup: GROUP.galvanize })],
    note: "GCD, only during Seraphism (180s recast, 20s). 240-potency heal + Galvanize (180%).",
  },
];

export const AST: Skill[] = [
  {
    id: "collective-unconscious", job: "AST", name: "Collective Unconscious", actionId: 3613, cooldownSec: 60, minLevel: 58,
    effects: [mit(0.1, 10, "party")],
    note: "Channelled; the 10% lasts 10s. Players in the ring also get a regen.",
  },
  {
    id: "sun-sign", job: "AST", name: "Sun Sign", actionId: 37031, cooldownSec: 120, minLevel: 100,
    effects: [mit(0.1, 15, "party")],
    note: "Usable after Neutral Sect (within 30s).",
  },
  {
    id: "exaltation", job: "AST", name: "Exaltation", actionId: 25873, cooldownSec: 60, minLevel: 86,
    effects: [mit(0.1, 8, "target")],
    note: "Heals 500 potency when it ends.",
  },
  {
    id: "celestial-intersection", job: "AST", name: "Celestial Intersection", actionId: 16556, cooldownSec: 30, charges: 2, minLevel: 74,
    effects: [shieldPotency(400, 30, "target")],
    note: "200-potency heal + a barrier of 200% of it.",
  },
  {
    id: "the-bole", job: "AST", name: "The Bole", actionId: 37027, cooldownSec: 120, minLevel: 30,
    effects: [mit(0.1, 15, "target")],
    note: "Card from Umbral Draw (draws alternate every 60s, so once per 120s).",
  },
  {
    id: "the-spire", job: "AST", name: "The Spire", actionId: 37025, cooldownSec: 120, minLevel: 30,
    effects: [shieldPotency(400, 30, "target")],
    note: "Card from Astral Draw (draws alternate every 60s, so once per 120s).",
  },
  {
    id: "aspected-benefic-ns", job: "AST", name: "Aspected Benefic (Neutral Sect)", actionId: 3595, gcd: true, cooldownSec: 2.5, minLevel: 80,
    effects: [shieldPotency(625, 30, "target")],
    note: "GCD, only during Neutral Sect (120s recast, 20s). 250-potency heal + a barrier of 250% of it.",
  },
  {
    id: "helios-conjunction-ns", job: "AST", name: "Helios Conjunction (Neutral Sect)", actionId: 37030, gcd: true, cooldownSec: 2.5, minLevel: 96,
    effects: [shieldPotency(312.5, 30, "party")],
    note: "GCD, only during Neutral Sect (120s recast, 20s). 250-potency heal + a barrier of 125% of it.",
  },
];

export const SGE: Skill[] = [
  {
    id: "kerachole", job: "SGE", name: "Kerachole", actionId: 24298, cooldownSec: 30, minLevel: 50,
    effects: [mit(0.1, 15, "party", "all", { stackGroup: GROUP.kerachole })],
    note: "Costs 1 Addersgall. Doesn't stack with Taurochole. 100-potency regen.",
  },
  {
    id: "taurochole", job: "SGE", name: "Taurochole", actionId: 24303, cooldownSec: 45, minLevel: 62,
    effects: [mit(0.1, 15, "target", "all", { stackGroup: GROUP.kerachole })],
    note: "Costs 1 Addersgall. Doesn't stack with Kerachole. 700-potency heal.",
  },
  {
    id: "holos", job: "SGE", name: "Holos", actionId: 24310, cooldownSec: 120, minLevel: 76,
    effects: [mit(0.1, 20, "party"), shieldPotency(300, 30, "party")],
  },
  {
    id: "panhaima", job: "SGE", name: "Panhaima", actionId: 24311, cooldownSec: 120, minLevel: 80,
    effects: [shieldPotency(200, 15, "party", { stacks: 5 })],
    note: "200-potency barrier with 5 refresh stacks: each time it breaks, a stack restores it. Leftover stacks heal 100 potency each (not modelled).",
  },
  {
    id: "haima", job: "SGE", name: "Haima", actionId: 24305, cooldownSec: 120, minLevel: 70,
    effects: [shieldPotency(300, 15, "target", { stacks: 5 })],
    note: "300-potency barrier with 5 refresh stacks: each time it breaks, a stack restores it. Leftover stacks heal 150 potency each (not modelled).",
  },
  {
    id: "eukrasian-diagnosis", job: "SGE", name: "Eukrasian Diagnosis", actionId: 24291, gcd: true, cooldownSec: 1.5, minLevel: 30,
    effects: [shieldPotency(540, 30, "target", { stackGroup: GROUP.galvanize })],
    note: "GCD (1.5s, after Eukrasia). 300-potency heal + a barrier of 180%; a crit adds Differential Diagnosis (not modelled). Doesn't stack with Eukrasian Prognosis or Galvanize. Zoe (+50%) isn't modelled.",
  },
  {
    id: "eukrasian-prognosis-ii", job: "SGE", name: "Eukrasian Prognosis II", actionId: 37034, gcd: true, cooldownSec: 1.5, minLevel: 96,
    effects: [shieldPotency(360, 30, "party", { stackGroup: GROUP.galvanize })],
    note: "GCD (1.5s, after Eukrasia). 100-potency heal + a barrier of 360%. Doesn't stack with Eukrasian Diagnosis or Galvanize. Zoe (+50%) isn't modelled.",
  },
];
