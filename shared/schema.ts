/**
 * Runtime schemas (zod) for every data shape that crosses a trust boundary:
 * static timeline JSON, job skill data, and plans loaded from URLs / files /
 * localStorage. TypeScript types are inferred from these in ./types.ts.
 */
import { z } from "zod";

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

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "must be a lowercase-kebab slug");

export const TimelineEventSchema = z.object({
  id: slug,
  tSec: z.number().finite(),
  name: z.string().min(1),
  abilityId: z.number().int().positive().optional(),
  kind: z.enum(EVENT_KINDS),
  /** Omitted until known; the damage calc treats such hits as un-typed (only "all" mitigation applies). */
  damageType: z.enum(DAMAGE_TYPES).optional(),
  targets: z.enum(EVENT_TARGETS),
  /** Median per-target unmitigated damage (FFLogs `unmitigatedAmount`), per hit. */
  unmitigatedDamage: z.number().int().nonnegative().optional(),
  hits: z.number().int().positive().optional(),
  note: z.string().optional(),
  /** kind/targets/damageType/unmitigatedDamage are stand-ins, not real data. Remove once annotated. */
  placeholder: z.literal(true).optional(),
});

export const PhaseSchema = z.object({ name: z.string().min(1), startSec: z.number().nonnegative() });

export const TimelineSchema = z
  .object({
    id: slug,
    name: z.string().min(1),
    boss: z.string().min(1),
    category: slug,
    level: z.number().int().min(1).max(100),
    durationSec: z.number().positive(),
    source: z
      .object({
        logs: z.number().int().nonnegative(),
        encounterId: z.number().int().optional(),
        generatedFrom: z.string().optional(),
        generatedAt: z.string().optional(),
      })
      .optional(),
    phases: z.array(PhaseSchema).optional(),
    /** Free-form maintainer notes (e.g. outstanding TODOs for this timeline). */
    notes: z.array(z.string()).optional(),
    events: z.array(TimelineEventSchema),
  })
  .superRefine((tl, ctx) => {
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
  });

export const TimelineIndexSchema = z.object({
  categories: z.array(
    z.object({
      id: slug,
      name: z.string().min(1),
      timelines: z.array(z.object({ id: slug, name: z.string().min(1) })),
    }),
  ),
});

// ---------------------------------------------------------------- skills

const pct = z.number().gt(0).lte(1);
const effectTarget = z.enum(["self", "party", "target"]);

export const EffectSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("mit"),
    pct,
    damageType: z.enum(["all", "physical", "magical"]),
    target: effectTarget,
    durationSec: z.number().positive(),
  }),
  z
    .object({
      kind: z.literal("shield"),
      /** Shield size as a fraction of max HP (see hpOf). */
      hpPct: pct.optional(),
      /** Whose max HP hpPct scales with: the shielded target (default) or the caster (e.g. Divine Veil). */
      hpOf: z.enum(["target", "caster"]).optional(),
      /** Shield size in heal potency; converted with plan.settings.shieldPotencyToHp. */
      potency: z.number().positive().optional(),
      target: effectTarget,
      durationSec: z.number().positive(),
    })
    .refine((e) => (e.hpPct === undefined) !== (e.potency === undefined), "shield needs exactly one of hpPct / potency"),
  z.object({
    kind: z.literal("maxhp"),
    pct,
    target: z.enum(["self", "party"]),
    durationSec: z.number().positive(),
  }),
  z.object({
    kind: z.literal("invuln"),
    target: z.literal("self"),
    durationSec: z.number().positive(),
  }),
]);

export const SkillSchema = z.object({
  id: slug,
  job: JobSchema.optional(), // omitted for role actions shared by several jobs
  name: z.string().min(1),
  icon: z.string().optional(),
  cooldownSec: z.number().positive(),
  charges: z.number().int().min(2).optional(),
  minLevel: z.number().int().min(1).max(100),
  effects: z.array(EffectSchema).min(1),
  /** Skills with the same group share one recast timer (e.g. Bloodwhetting / Nascent Flash). */
  cooldownGroup: slug.optional(),
  /** Modelling caveats shown in the UI (gauge costs, prerequisites, simplifications). */
  note: z.string().optional(),
});

// ---------------------------------------------------------------- plans

export const PLAN_VERSION = 1;
export const PARTY_SIZE = 8;

const slot = z.number().int().min(0).max(PARTY_SIZE - 1);

export const PlacementSchema = z.object({
  id: z.string().min(1),
  slot,
  skillId: slug,
  tSec: z.number().finite(),
  /** For single-target skills (e.g. Intervention), which party slot receives the effect. */
  targetSlot: slot.optional(),
});

export const PartyMemberSchema = z.object({
  slot,
  job: JobSchema,
  maxHp: z.number().int().positive().optional(),
});

export const PlanSettingsSchema = z.object({
  prepullSec: z.number().min(0).max(30),
  /** HP per point of shield potency (depends on gear; user-tunable estimate). */
  shieldPotencyToHp: z.number().positive(),
});

export const PlanSchema = z
  .object({
    version: z.literal(PLAN_VERSION),
    timelineId: slug,
    name: z.string().max(100).optional(),
    party: z.array(PartyMemberSchema).length(PARTY_SIZE),
    placements: z.array(PlacementSchema).max(2000),
    settings: PlanSettingsSchema,
  })
  .superRefine((plan, ctx) => {
    const slots = new Set(plan.party.map((m) => m.slot));
    if (slots.size !== PARTY_SIZE) ctx.addIssue({ code: "custom", path: ["party"], message: "party slots must be 0..7, each once" });
  });
