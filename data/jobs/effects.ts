/** Small constructors so skill tables read like tooltips. Percentages are fractions (0.1 = 10%). */
import type { Effect } from "../../shared/types.ts";

type Target = "self" | "party" | "target";
type DamageType = "all" | "physical" | "magical";

/** Optional extras shared by every effect kind (see EffectSchema). */
export interface EffectOpts {
  /** Effects in one group don't stack on a target (e.g. Troubadour / Tactician / Shield Samba). */
  stackGroup?: string;
  /** Only applies if the caster has one of these skills active when casting. */
  requiresCasterActive?: string[];
}

const extras = (o: EffectOpts = {}) => ({
  ...(o.stackGroup ? { stackGroup: o.stackGroup } : {}),
  ...(o.requiresCasterActive ? { requiresCasterActive: o.requiresCasterActive } : {}),
});

export const mit = (pct: number, durationSec: number, target: Target, damageType: DamageType = "all", opts?: EffectOpts): Effect => ({
  kind: "mit", pct, damageType, target, durationSec, ...extras(opts),
});

/** Separate physical / magical percentages (e.g. Feint, Dark Missionary). */
export const mitSplit = (physical: number, magical: number, durationSec: number, target: Target, opts?: EffectOpts): Effect[] => [
  mit(physical, durationSec, target, "physical", opts),
  mit(magical, durationSec, target, "magical", opts),
];

/** Shield sized as a fraction of the shielded target's max HP (or the caster's, with hpOf: "caster"). */
export const shieldHp = (hpPct: number, durationSec: number, target: Target, hpOf: "target" | "caster" = "target", opts?: EffectOpts): Effect => ({
  kind: "shield", hpPct, durationSec, target, ...(hpOf === "caster" ? { hpOf } : {}), ...extras(opts),
});

/**
 * Shield sized in heal potency (converted with the plan's potency→HP setting for the caster's role).
 * `stacks`: Haima-style refreshes after the shield is fully absorbed.
 */
export const shieldPotency = (potency: number, durationSec: number, target: Target, opts?: EffectOpts & { stacks?: number }): Effect => ({
  kind: "shield", potency, durationSec, target, ...(opts?.stacks ? { stacks: opts.stacks } : {}), ...extras(opts),
});

export const maxHp = (pct: number, durationSec: number, target: Target, opts?: EffectOpts): Effect => ({
  kind: "maxhp", pct, durationSec, target, ...extras(opts),
});

export const invuln = (durationSec: number): Effect => ({ kind: "invuln", target: "self", durationSec });

/** Stack groups used by more than one skill. */
export const GROUP = {
  /** Troubadour, Tactician and Shield Samba don't stack with each other. */
  partyRangedMit: "party-ranged-mit",
  /** Kerachole and Taurochole don't stack with each other. */
  kerachole: "kerachole-taurochole",
  /**
   * Scholar's Galvanize (Adloquium, Succor/Concitation, Manifestation/Accession,
   * Deployment Tactics) and Sage's Eukrasian Diagnosis/Prognosis shields don't
   * stack. Modelled as "the newest replaces the older".
   */
  galvanize: "galvanize",
} as const;
