import { create } from "zustand";
import { validatePlacement, type Violation } from "../../shared/cooldowns.ts";
import { PARTY_SIZE, PLAN_VERSION } from "../../shared/schema.ts";
import type { Job, Placement, Plan, PlanSettings, Timeline, TimelineIndex } from "../../shared/types.ts";
import { CATALOG } from "../../data/jobs/index.ts";
import { fetchTimeline, fetchTimelineIndex } from "../lib/timelineData.ts";

export const DEFAULT_PARTY: Job[] = ["PLD", "WAR", "WHM", "SCH", "MNK", "DRG", "BRD", "BLM"];
export const DEFAULT_SETTINGS = { prepullSec: 10, shieldPotencyToHp: 50 };

export function makeDefaultPlan(timelineId: string, previous?: Plan): Plan {
  return {
    version: PLAN_VERSION,
    timelineId,
    party: previous?.party ?? Array.from({ length: PARTY_SIZE }, (_, slot) => ({ slot, job: DEFAULT_PARTY[slot]! })),
    placements: [],
    settings: previous?.settings ?? DEFAULT_SETTINGS,
  };
}

const HISTORY_LIMIT = 100;
export const ZOOM = { min: 2, max: 40, default: 8 };

export interface Notice {
  variant: "critical" | "warning" | "info";
  title: string;
  lines: string[];
}

interface PlanState {
  index: TimelineIndex | null;
  timeline: Timeline | null;
  plan: Plan | null;
  loading: boolean;
  error: string | null;

  selectedSlot: number;
  selectedPlacementId: string | null;
  hoveredEventId: string | null;
  pinnedEventId: string | null;
  pxPerSec: number;
  notice: Notice | null;

  past: Plan[];
  future: Plan[];

  loadIndex(): Promise<void>;
  selectFight(id: string): Promise<void>;
  selectSlot(slot: number): void;
  setJob(slot: number, job: Job): void;
  setMaxHp(slot: number, maxHp: number | undefined): void;
  /** Update plan settings. Lowering prepull removes placements that fall before it. */
  setSettings(patch: Partial<PlanSettings>): void;
  /** Add or move a placement; rejected (with a notice) if it causes violations. */
  upsertPlacement(p: Placement): Violation[];
  removePlacement(id: string): void;
  clearPlacements(): void;
  selectPlacement(id: string | null): void;
  hoverEvent(id: string | null): void;
  pinEvent(id: string | null): void;
  setZoom(pxPerSec: number): void;
  setNotice(n: Notice | null): void;
  undo(): void;
  redo(): void;
}

export const usePlanStore = create<PlanState>()((set, get) => {
  /** Replace the plan, recording history. */
  const commit = (next: Plan) => {
    const { plan, past } = get();
    if (!plan) return;
    set({ plan: next, past: [...past, plan].slice(-HISTORY_LIMIT), future: [] });
  };

  return {
    index: null,
    timeline: null,
    plan: null,
    loading: false,
    error: null,
    selectedSlot: 0,
    selectedPlacementId: null,
    hoveredEventId: null,
    pinnedEventId: null,
    pxPerSec: ZOOM.default,
    notice: null,
    past: [],
    future: [],

    async loadIndex() {
      try {
        const index = await fetchTimelineIndex();
        set({ index });
        const first = index.categories[0]?.timelines[0];
        if (first && !get().timeline) await get().selectFight(first.id);
      } catch (err) {
        set({ error: String(err) });
      }
    },

    async selectFight(id) {
      set({ loading: true, error: null });
      try {
        const timeline = await fetchTimeline(id);
        set({
          timeline,
          plan: makeDefaultPlan(id, get().plan ?? undefined),
          past: [],
          future: [],
          selectedPlacementId: null,
          hoveredEventId: null,
          pinnedEventId: null,
          notice: null,
        });
      } catch (err) {
        set({ error: String(err) });
      } finally {
        set({ loading: false });
      }
    },

    selectSlot(slot) {
      set({ selectedSlot: slot });
    },

    setJob(slot, job) {
      const { plan } = get();
      if (!plan) return;
      const usable = new Set(CATALOG.forJob(job).map((s) => s.id));
      const dropped = plan.placements.filter((p) => p.slot === slot && !usable.has(p.skillId)).length;
      commit({
        ...plan,
        party: plan.party.map((m) => (m.slot === slot ? { slot, job } : m)),
        placements: plan.placements.filter((p) => p.slot !== slot || usable.has(p.skillId)),
      });
      if (dropped > 0) {
        set({ notice: { variant: "info", title: `Removed ${dropped} skill(s) ${job} can't use`, lines: [] } });
      }
    },

    setMaxHp(slot, maxHp) {
      const { plan } = get();
      if (!plan) return;
      commit({
        ...plan,
        party: plan.party.map((m) => {
          if (m.slot !== slot) return m;
          const { maxHp: _old, ...rest } = m;
          return maxHp === undefined ? rest : { ...rest, maxHp };
        }),
      });
    },

    setSettings(patch) {
      const { plan } = get();
      if (!plan) return;
      const settings = { ...plan.settings, ...patch };
      const kept = plan.placements.filter((p) => p.tSec >= -settings.prepullSec);
      const dropped = plan.placements.length - kept.length;
      commit({ ...plan, settings, placements: kept });
      if (dropped > 0) {
        set({ notice: { variant: "info", title: `Removed ${dropped} skill(s) placed before the new prepull`, lines: [] } });
      }
    },

    upsertPlacement(p) {
      const { plan, timeline } = get();
      if (!plan || !timeline) return [];
      const violations = validatePlacement(p, { plan, timeline, catalog: CATALOG });
      if (violations.length > 0) {
        set({ notice: { variant: "critical", title: "Can't place that there", lines: violations.map((v) => v.message) } });
        return violations;
      }
      commit({ ...plan, placements: [...plan.placements.filter((x) => x.id !== p.id), p] });
      set({ notice: null, selectedPlacementId: p.id });
      return [];
    },

    removePlacement(id) {
      const { plan, selectedPlacementId } = get();
      if (!plan) return;
      commit({ ...plan, placements: plan.placements.filter((p) => p.id !== id) });
      if (selectedPlacementId === id) set({ selectedPlacementId: null });
    },

    clearPlacements() {
      const { plan } = get();
      if (!plan || plan.placements.length === 0) return;
      commit({ ...plan, placements: [] });
      set({ selectedPlacementId: null });
    },

    selectPlacement(id) {
      set({ selectedPlacementId: id });
    },
    hoverEvent(id) {
      set({ hoveredEventId: id });
    },
    pinEvent(id) {
      set({ pinnedEventId: get().pinnedEventId === id ? null : id });
    },
    setZoom(pxPerSec) {
      set({ pxPerSec: Math.min(ZOOM.max, Math.max(ZOOM.min, pxPerSec)) });
    },
    setNotice(notice) {
      set({ notice });
    },

    undo() {
      const { plan, past, future } = get();
      const prev = past.at(-1);
      if (!plan || !prev) return;
      set({ plan: prev, past: past.slice(0, -1), future: [plan, ...future] });
    },
    redo() {
      const { plan, past, future } = get();
      const next = future[0];
      if (!plan || !next) return;
      set({ plan: next, past: [...past, plan], future: future.slice(1) });
    },
  };
});

export const newPlacementId = () => crypto.randomUUID().slice(0, 8);
