/** Small constructors so skill tables read like tooltips. Percentages are fractions (0.1 = 10%). */
import type { Effect } from "../../shared/types.ts";

type Target = "self" | "party" | "target";

export const mit = (pct: number, durationSec: number, target: Target, damageType: "all" | "physical" | "magical" = "all"): Effect => ({
  kind: "mit", pct, damageType, target, durationSec,
});

/** Shield sized as a fraction of the shielded target's max HP (or the caster's, with hpOf: "caster"). */
export const shieldHp = (hpPct: number, durationSec: number, target: Target, hpOf: "target" | "caster" = "target"): Effect => ({
  kind: "shield", hpPct, durationSec, target, ...(hpOf === "caster" ? { hpOf } : {}),
});

/** Shield sized in heal potency (converted with the plan's shieldPotencyToHp). */
export const shieldPotency = (potency: number, durationSec: number, target: Target): Effect => ({
  kind: "shield", potency, durationSec, target,
});

export const maxHp = (pct: number, durationSec: number, target: "self" | "party"): Effect => ({
  kind: "maxhp", pct, durationSec, target,
});

export const invuln = (durationSec: number): Effect => ({ kind: "invuln", target: "self", durationSec });
