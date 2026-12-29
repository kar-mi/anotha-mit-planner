/**
 * Runtime schemas (zod/mini) for every data shape that crosses a trust boundary:
 * static timeline JSON, job skill data, and plans loaded from URLs / files /
 * localStorage. TypeScript types are inferred from these in ./types.ts.
 */
// zod/mini is the tree-shakable functional API (~8 KB gzipped vs ~26 KB for classic zod).
import * as z from "zod/mini";
import { en } from "zod/locales";

// zod/mini ships without messages ("Invalid input"); English adds ~1 KB gzipped.
z.config(en());

// ---------------------------------------------------------------- jobs

export const JOBS = [
  "PLD", "WAR", "DRK", "GNB",
  "WHM", "SCH", "AST", "SGE",
  "MNK", "DRG", "NIN", "SAM", "RPR", "VPR",
  "BRD", "MCH", "DNC",
  "BLM", "SMN", "RDM", "PCT",
] as const;
export const JobSchema = z.enum(JOBS);

export const ROLES = ["tank", "healer", "melee", "ranged", "caster"] as const;
export const RoleSchema = z.enum(ROLES);

// ---------------------------------------------------------------- timelines

export const EVENT_KINDS = [
  "raidwide", "tankbuster", "shared-tb", "stack", "spread", "dot", "enrage", "info",
] as const;
export const DAMAGE_TYPES = ["physical", "magical", "darkness"] as const;
export const EVENT_TARGETS = ["party", "mt", "ot", "tanks", "random", "none"] as const;

const slug = z.string().check(z.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be a lowercase-kebab slug"));

export const TimelineEventSchema = z.object({
  id: slug,
  tSec: z.number(),
  name: z.string().check(z.minLength(1)),
  abilityId: z.optional(z.int().check(z.positive())),
  kind: z.enum(EVENT_KINDS),
  /** Omitted until known; the damage calc treats such hits as un-typed (only "all" mitigation applies). */
  damageType: z.optional(z.enum(DAMAGE_TYPES)),
  targets: z.enum(EVENT_TARGETS),
  /**
   * Median per-target unmitigated damage (FFLogs `unmitigatedAmount`), per hit.
   * What a healer or caster takes (other roles: defaults.damageTaken), or what the tank takes when only tanks are hit.
   */
  unmitigatedDamage: z.optional(z.int().check(z.nonnegative())),
  /** Same, measured on tanks, for events that hit both. Used instead of the tank multiplier. */
  tankUnmitigatedDamage: z.optional(z.int().check(z.nonnegative())),
  /** Fixed damage (some DoTs): mitigation doesn't reduce it. Shields and invulns still work. */
  ignoresMitigation: z.optional(z.literal(true)),
  hits: z.optional(z.int().check(z.positive())),
  note: z.optional(z.string()),
  /** kind/targets/damageType/unmitigatedDamage are stand-ins, not real data. Remove once annotated. */
  placeholder: z.optional(z.literal(true)),
});

/** Role -> max HP. Used by timeline defaults; a missing role falls back to the global estimate. */
const RoleHpSchema = z.object({
  tank: z.optional(z.int().check(z.positive())),
  healer: z.optional(z.int().check(z.positive())),
  melee: z.optional(z.int().check(z.positive())),
  ranged: z.optional(z.int().check(z.positive())),
  caster: z.optional(z.int().check(z.positive())),
});

const multiplier = z.optional(z.number().check(z.positive()));
/** Role -> damage taken from the same hit, relative to healers and casters (1). A missing role takes 1. */
const RoleDamageSchema = z.object({ tank: multiplier, melee: multiplier, ranged: multiplier });

/**
 * Per-fight gear assumptions (e.g. an ultimate's item-level sync). Each value
 * falls back to the global defaults in shared/jobs.ts.
 */
export const TimelineDefaultsSchema = z.object({
  /** Where the numbers came from (BiS set, sync), for maintainers. */
  source: z.optional(z.string()),
  maxHp: z.optional(RoleHpSchema),
  /** Armor and role traits, per damage type; measured by `bun run analyze`. */
  damageTaken: z.optional(z.object({ physical: z.optional(RoleDamageSchema), magical: z.optional(RoleDamageSchema) })),
  /** HP per point of shield potency cast by a healer (or any non-tank). */
  shieldPotencyToHp: z.optional(z.number().check(z.positive())),
  /** HP per point of shield potency cast by a tank (Bloodwhetting, Guardian…). */
  tankPotencyToHp: z.optional(z.number().check(z.positive())),
});

/** Full party and light party (4-player duties). */
export const PARTY_SIZE = 8;
export const LIGHT_PARTY_SIZE = 4;

export const PhaseSchema = z.object({ name: z.string().check(z.minLength(1)), startSec: z.number().check(z.nonnegative()) });

export const TimelineSchema = z
  .object({
    id: slug,
    name: z.string().check(z.minLength(1)),
    boss: z.string().check(z.minLength(1)),
    category: slug,
    level: z.int().check(z.gte(1), z.lte(100)),
    /** Players in the fight; omitted = 8. */
    partySize: z.optional(z.union([z.literal(LIGHT_PARTY_SIZE), z.literal(PARTY_SIZE)])),
    durationSec: z.number().check(z.positive()),
    /** More events are in manual/<id>.json (ManualEventsSchema); merged in when the fight loads. */
    manualEvents: z.optional(z.literal(true)),
    source: z.optional(
      z.object({
        logs: z.int().check(z.nonnegative()),
        encounterId: z.optional(z.int()),
        generatedFrom: z.optional(z.string()),
        generatedAt: z.optional(z.string()),
      }),
    ),
    phases: z.optional(z.array(PhaseSchema)),
    defaults: z.optional(TimelineDefaultsSchema),
    /** Free-form maintainer notes (e.g. outstanding TODOs for this timeline). */
    notes: z.optional(z.array(z.string())),
    events: z.array(TimelineEventSchema),
  })
  .check(
    z.superRefine((tl, ctx) => {
    const seen = new Set<string>();
    tl.events.forEach((ev, i) => {
      if (seen.has(ev.id)) ctx.addIssue({ code: "custom", path: ["events", i, "id"], message: `duplicate event id "${ev.id}"` });
      seen.add(ev.id);
      if (ev.tSec > tl.durationSec) {
        ctx.addIssue({ code: "custom", path: ["events", i, "tSec"], message: `event at ${ev.tSec}s is after durationSec ${tl.durationSec}` });
      }
      const prev = tl.events[i - 1];
      if (prev && prev.tSec > ev.tSec) {
        ctx.addIssue({ code: "custom", path: ["events", i, "tSec"], message: "events must be sorted by tSec" });
      }
    });
    tl.phases?.forEach((ph, i) => {
      const prev = tl.phases?.[i - 1];
      if (prev && prev.startSec > ph.startSec) {
        ctx.addIssue({ code: "custom", path: ["phases", i, "startSec"], message: "phases must be sorted by startSec" });
      }
    });
    }),
  );

/** data/timelines/manual/<id>.json: hand-made events, kept apart so re-importing never drops them. */
export const ManualEventsSchema = z.object({
  id: slug,
  /** Set when these events run past the main timeline's end (e.g. an enrage few clears reach). */
  durationSec: z.optional(z.number().check(z.positive())),
  notes: z.optional(z.array(z.string())),
  events: z.array(TimelineEventSchema),
});

export const TimelineIndexSchema = z.object({
  categories: z.array(
    z.object({
      id: slug,
      name: z.string().check(z.minLength(1)),
      timelines: z.array(z.object({ id: slug, name: z.string().check(z.minLength(1)) })),
    }),
  ),
});

// ---------------------------------------------------------------- skills

const pct = z.number().check(z.gt(0), z.lte(1));
const effectTarget = z.enum(["self", "party", "target"]);

/**
 * Fields shared by every effect kind.
 * - stackGroup: effects in the same group don't stack on one target. Without it,
 *   the group is the effect itself (two Reprisals don't stack). Mits keep the
 *   strongest; shields keep the most recent cast.
 * - requiresCasterActive: the effect only applies if, when it's cast, the caster
 *   has one of these skills active on themselves (Intervention's Rampart bonus).
 */
const effectCommon = {
  durationSec: z.number().check(z.positive()),
  stackGroup: z.optional(slug),
  requiresCasterActive: z.optional(z.array(slug).check(z.minLength(1))),
};

export const EffectSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("mit"),
    pct,
    damageType: z.enum(["all", "physical", "magical"]),
    target: effectTarget,
    ...effectCommon,
  }),
  z
    .object({
      kind: z.literal("shield"),
      /** Shield size as a fraction of max HP (see hpOf). */
      hpPct: z.optional(pct),
      /** Whose max HP hpPct scales with: the shielded target (default) or the caster (e.g. Divine Veil). */
      hpOf: z.optional(z.enum(["target", "caster"])),
      /** Shield size in heal potency; converted with plan.settings.shieldPotencyToHp. */
      potency: z.optional(z.number().check(z.positive())),
      /**
       * Haima-style stacks: when the shield is fully absorbed, a stack is used and
       * the shield is restored to full, up to this many extra times.
       */
      stacks: z.optional(z.int().check(z.gte(1))),
      target: effectTarget,
      ...effectCommon,
    })
    .check(z.refine((e) => (e.hpPct === undefined) !== (e.potency === undefined), "shield needs exactly one of hpPct / potency")),
  z.object({
    kind: z.literal("maxhp"),
    pct,
    target: effectTarget,
    ...effectCommon,
  }),
  z.object({
    kind: z.literal("invuln"),
    target: z.literal("self"),
    ...effectCommon,
  }),
]);

export const SkillSchema = z.object({
  id: slug,
  job: z.optional(JobSchema), // omitted for role actions shared by several jobs
  name: z.string().check(z.minLength(1)),
  /** Game Action row id (XIVAPI `Action` sheet), used by scripts/audit-skills.ts and fetch-icons.ts. */
  actionId: z.optional(z.int().check(z.positive())),
  /** Icon file name under static/icons/ (see scripts/fetch-icons.ts). */
  icon: z.optional(z.string().check(z.regex(/^[a-z0-9-]+\.png$/, "must be a <slug>.png file name"))),
  /** A GCD spell (Adloquium, Eukrasian Prognosis…); cooldownSec is its recast. */
  gcd: z.optional(z.literal(true)),
  cooldownSec: z.number().check(z.positive()),
  charges: z.optional(z.int().check(z.gte(2))),
  minLevel: z.int().check(z.gte(1), z.lte(100)),
  effects: z.array(EffectSchema).check(z.minLength(1)),
  /** Skills with the same group share one recast timer (e.g. Bloodwhetting / Nascent Flash). */
  cooldownGroup: z.optional(slug),
  /** Modelling caveats shown in the UI (gauge costs, prerequisites, simplifications). */
  note: z.optional(z.string()),
});

// ---------------------------------------------------------------- plans

export const PLAN_VERSION = 1;

const slot = z.int().check(z.gte(0), z.lte(PARTY_SIZE - 1));

export const PlacementSchema = z.object({
  id: z.string().check(z.minLength(1)),
  slot,
  skillId: slug,
  tSec: z.number(),
  /** For single-target skills (e.g. Intervention), which party slot receives the effect. */
  targetSlot: z.optional(slot),
});

export const PartyMemberSchema = z.object({
  slot,
  job: JobSchema,
  maxHp: z.optional(z.int().check(z.positive())),
});

export const PlanSettingsSchema = z.object({
  prepullSec: z.number().check(z.gte(0), z.lte(30)),
  /** Override: HP per point of shield potency cast by a healer or DPS. Omitted = the fight's default. */
  shieldPotencyToHp: z.optional(z.number().check(z.positive())),
  /** Override: HP per point of shield potency cast by a tank. Omitted = the fight's default. */
  tankPotencyToHp: z.optional(z.number().check(z.positive())),
});

export const PlanSchema = z
  .object({
    version: z.literal(PLAN_VERSION),
    timelineId: slug,
    name: z.optional(z.string().check(z.maxLength(100))),
    party: z.array(PartyMemberSchema),
    placements: z.array(PlacementSchema).check(z.maxLength(2000)),
    settings: PlanSettingsSchema,
  })
  .check(
    z.superRefine((plan, ctx) => {
    const size = plan.party.length;
    if (size !== PARTY_SIZE && size !== LIGHT_PARTY_SIZE) {
      ctx.addIssue({ code: "custom", path: ["party"], message: `party must have ${LIGHT_PARTY_SIZE} or ${PARTY_SIZE} members` });
      return;
    }
    const slots = new Set(plan.party.map((m) => m.slot));
    if (slots.size !== size || plan.party.some((m) => m.slot >= size)) {
      ctx.addIssue({ code: "custom", path: ["party"], message: `party slots must be 0..${size - 1}, each once` });
    }
    plan.placements.forEach((p, i) => {
      if (p.slot >= size || (p.targetSlot ?? 0) >= size) {
        ctx.addIssue({ code: "custom", path: ["placements", i], message: "placement slot is outside the party" });
      }
    });
    }),
  );
