import type * as z from "zod/mini";
import type {
  EffectSchema, JOBS, ManualEventsSchema, PartyMemberSchema, PlacementSchema, PlanSchema, PlanSettingsSchema, ROLES,
  SkillSchema, TimelineDefaultsSchema, TimelineEventSchema, TimelineIndexSchema, TimelineSchema,
} from "./schema.ts";

export type Job = (typeof JOBS)[number];
export type Role = (typeof ROLES)[number];

export type Timeline = z.infer<typeof TimelineSchema>;
export type ManualEvents = z.infer<typeof ManualEventsSchema>;
export type TimelineEvent = z.infer<typeof TimelineEventSchema>;
export type TimelineIndex = z.infer<typeof TimelineIndexSchema>;
export type TimelineDefaults = z.infer<typeof TimelineDefaultsSchema>;
export type EventKind = TimelineEvent["kind"];
export type DamageType = NonNullable<TimelineEvent["damageType"]>;

export type Effect = z.infer<typeof EffectSchema>;
export type Skill = z.infer<typeof SkillSchema>;

export type Plan = z.infer<typeof PlanSchema>;
export type Placement = z.infer<typeof PlacementSchema>;
export type PartyMember = z.infer<typeof PartyMemberSchema>;
export type PlanSettings = z.infer<typeof PlanSettingsSchema>;
