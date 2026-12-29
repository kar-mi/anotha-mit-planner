import { create } from "zustand";
import { validatePlacement, type Violation } from "../../shared/cooldowns.ts";
import { LIGHT_PARTY_SIZE, PARTY_SIZE, PLAN_VERSION } from "../../shared/schema.ts";
import type { Job, Placement, Plan, PlanSettings, Timeline, TimelineIndex } from "../../shared/types.ts";
import { CATALOG } from "../../data/jobs/index.ts";
import { fetchTimeline, fetchTimelineIndex } from "../lib/timelineData.ts";
import { createPlanStorage, StorageError, type Draft, type PlanSource, type PlanStorage } from "../lib/storage.ts";
import { decodePlan, ShareError } from "../../shared/share.ts";
import { gridStep, snapTo } from "../components/Timeline/layout.ts";

/** Side-effecting dependencies, swappable in tests. */
export const storeDeps: {
  storage: PlanStorage;
  fetchTimeline: (id: string) => Promise<Timeline>;
  fetchTimelineIndex: () => Promise<TimelineIndex>;
} = { storage: createPlanStorage(), fetchTimeline, fetchTimelineIndex };

export interface InitOptions {
  /** `#p=` share code from the URL. */
  shareCode?: string;
  /** `#f=` fight id from the URL. */
  fightId?: string;
}

export const DEFAULT_PARTY: Job[] = ["PLD", "WAR", "WHM", "SCH", "MNK", "DRG", "BRD", "BLM"];
/** Default for 4-player fights. */
export const DEFAULT_LIGHT_PARTY: Job[] = ["PLD", "SGE", "VPR", "BLM"];
/** Potency→HP conversions are omitted: the fight's (or global) default applies until the user overrides them. */
export const DEFAULT_SETTINGS: PlanSettings = { prepullSec: 10 };
/** Plans saved before per-fight defaults stored this value as the (then) default; treat it as "unset". */
const LEGACY_DEFAULT_POTENCY = 50;

/** Blank plan for a fight. Keeps the previous party only if it has the right size. */
export function makeDefaultPlan(timelineId: string, previous?: Plan, partySize: number = PARTY_SIZE): Plan {
  const jobs = partySize === LIGHT_PARTY_SIZE ? DEFAULT_LIGHT_PARTY : DEFAULT_PARTY;
  return {
    version: PLAN_VERSION,
    timelineId,
    party: previous?.party.length === partySize ? previous.party : jobs.map((job, slot) => ({ slot, job })),
    placements: [],
    settings: previous?.settings ?? DEFAULT_SETTINGS,
  };
}

const HISTORY_LIMIT = 100;
/** Keyboard/click placement lands this long before the pinned hit. */
export const KEYBOARD_LEAD_SEC = 2;
export const ZOOM = { min: 2, max: 40, default: 8 };

export interface Notice {
  variant: "critical" | "warning" | "info" | "success";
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

  /** Library entry this plan is saved as, if any. */
  savedId: string | null;
  /** The plan as last saved/loaded; `plan !== savedPlan` means unsaved changes. */
  savedPlan: Plan | null;
  /** Where the current plan came from. */
  source: PlanSource;

  loadIndex(): Promise<void>;
  /** Startup: shared link > autosaved draft > `#f=` fight > first fight. */
  init(opts?: InitOptions): Promise<void>;
  /** Start a fresh plan for a fight (keeps the party and settings). */
  selectFight(id: string): Promise<void>;
  /** Replace the current plan, loading its fight. Returns false on failure (with a notice). */
  loadPlan(plan: Plan, opts: { savedId?: string | null; source: PlanSource; baseline?: Plan | null }): Promise<boolean>;
  /** Open a `#p=` share code as an unsaved copy. */
  openShareCode(code: string): Promise<boolean>;
  openSaved(id: string): Promise<boolean>;
  /** Blank plan for the current fight. */
  newPlan(): void;
  setPlanName(name: string): void;
  /** Save to My plans (updates the linked entry unless `asCopy`). */
  saveToLibrary(opts?: { asCopy?: boolean }): boolean;
  /** Delete from My plans; unlinks the current plan if it was that entry. */
  deleteSaved(id: string): void;
  selectSlot(slot: number): void;
  setJob(slot: number, job: Job): void;
  setMaxHp(slot: number, maxHp: number | undefined): void;
  /** Update plan settings. Lowering prepull removes placements that fall before it. */
  setSettings(patch: Partial<PlanSettings>): void;
  /** Add or move a placement; rejected (with a notice) if it causes violations. */
  upsertPlacement(p: Placement): Violation[];
  removePlacement(id: string): void;
  /** Place a skill without dragging: KEYBOARD_LEAD_SEC before the pinned boss ability (floored to the zoom's grid), else at 0:00. */
  placeSkillAtCursor(skillId: string, casterSlot: number): void;
  /** Move the selected placement by dt seconds (rejected with a notice if invalid). */
  nudgeSelected(dt: number): void;
  /** Cycle the target of the selected targeted skill to the next/previous party slot. */
  retargetSelected(dir: 1 | -1): void;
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
  const fail = (title: string, err?: unknown) => {
    const lines = err === undefined ? [] : [err instanceof Error ? err.message : String(err)];
    set({ notice: { variant: "critical", title, lines } });
  };

  /**
   * Drop placements for skills that don't exist (any more) or the slot's job can't use,
   * and the legacy potency default (so the fight's default applies instead).
   */
  const sanitize = (input: Plan): { plan: Plan; dropped: number } => {
    let plan = input;
    if (plan.settings.shieldPotencyToHp === LEGACY_DEFAULT_POTENCY) {
      const { shieldPotencyToHp: _legacy, ...settings } = plan.settings;
      plan = { ...plan, settings };
    }
    const jobOf = new Map(plan.party.map((m) => [m.slot, m.job]));
    const placements = plan.placements.filter((p) => {
      const skill = CATALOG.byId.get(p.skillId);
      const job = jobOf.get(p.slot);
      return skill !== undefined && job !== undefined && CATALOG.forJob(job).includes(skill);
    });
    const dropped = plan.placements.length - placements.length;
    return { plan: dropped ? { ...plan, placements } : plan, dropped };
  };

  const fresh = {
    past: [] as Plan[],
    future: [] as Plan[],
    selectedPlacementId: null,
    hoveredEventId: null,
    pinnedEventId: null,
  };

  /** Keep the selected slot if the new party has it. */
  const slotIn = (plan: Plan) => ({ selectedSlot: get().selectedSlot < plan.party.length ? get().selectedSlot : 0 });

  /** Open the autosaved draft if it fits, else the requested (or first) fight. */
  const openFallback = async (draft: Draft | null, fightId?: string) => {
    const { index } = get();
    if (!index) return;
    const known = (id: string) => index.categories.some((c) => c.timelines.some((t) => t.id === id));

    if (draft && known(draft.plan.timelineId) && (!fightId || fightId === draft.plan.timelineId)) {
      const saved = draft.savedId ? storeDeps.storage.get(draft.savedId) : undefined;
      const savedId = saved ? saved.id : null;
      // Unchanged since last save -> share identity so it doesn't show as modified.
      const same = saved && JSON.stringify(saved.plan) === JSON.stringify(draft.plan);
      const ok = await get().loadPlan(same ? saved.plan : draft.plan, {
        savedId,
        source: draft.source,
        baseline: saved ? (same ? undefined : saved.plan) : null,
      });
      if (ok) return;
    }

    const fight = fightId && known(fightId) ? fightId : index.categories[0]?.timelines[0]?.id;
    if (fight) await get().selectFight(fight);
  };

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
    savedId: null,
    savedPlan: null,
    source: "new",

    async loadIndex() {
      try {
        set({ index: await storeDeps.fetchTimelineIndex() });
      } catch (err) {
        set({ error: `Couldn't load the fight list: ${String(err)}` });
      }
    },

    async init(opts = {}) {
      await get().loadIndex();
      if (!get().index) return;
      const draft = storeDeps.storage.loadDraft();

      if (opts.shareCode && (await get().openShareCode(opts.shareCode))) {
        // Opening a link replaces the autosaved draft; keep unsaved work from it in My plans.
        if (draft && draft.plan.placements.length > 0) {
          const saved = draft.savedId ? storeDeps.storage.get(draft.savedId) : undefined;
          if (!saved || JSON.stringify(saved.plan) !== JSON.stringify(draft.plan)) {
            try {
              const name = `${draft.plan.name ?? "Untitled plan"} (recovered draft)`;
              storeDeps.storage.save({ ...draft.plan, name: name.slice(0, 100) });
              set({ notice: { variant: "info", title: `Your previous unsaved plan was kept in My plans as "${name}"`, lines: [] } });
            } catch {
              // Best effort only.
            }
          }
        }
        return;
      }
      // A failed share link leaves an error notice; keep it visible over the fallback.
      const shareFailure = opts.shareCode ? get().notice : null;
      await openFallback(draft, opts.fightId);
      if (shareFailure) set({ notice: shareFailure });
    },

    async selectFight(id) {
      set({ loading: true, error: null });
      try {
        const timeline = await storeDeps.fetchTimeline(id);
        const plan = makeDefaultPlan(id, get().plan ?? undefined, timeline.partySize);
        set({ ...fresh, ...slotIn(plan), timeline, plan, savedId: null, savedPlan: null, source: "new", notice: null });
      } catch (err) {
        set({ error: `Couldn't load fight "${id}": ${String(err)}` });
      } finally {
        set({ loading: false });
      }
    },

    async loadPlan(input, { savedId = null, source, baseline }) {
      const { index, timeline: current } = get();
      if (index && !index.categories.some((c) => c.timelines.some((t) => t.id === input.timelineId))) {
        fail(`This plan is for a fight that isn't available ("${input.timelineId}")`);
        return false;
      }
      set({ loading: true });
      try {
        const timeline = current?.id === input.timelineId ? current : await storeDeps.fetchTimeline(input.timelineId);
        const size = timeline.partySize ?? PARTY_SIZE;
        if (input.party.length !== size) {
          fail(`This plan has ${input.party.length} players, but ${timeline.name} needs ${size}`);
          return false;
        }
        const { plan, dropped } = sanitize(input);
        set({
          ...fresh,
          ...slotIn(plan),
          timeline,
          plan,
          savedId,
          // baseline undefined: the loaded plan itself is the saved state.
          savedPlan: baseline === undefined ? (dropped ? input : plan) : baseline,
          source,
          error: null,
          notice: dropped
            ? { variant: "warning", title: `Removed ${dropped} skill(s) that aren't available for the party's jobs`, lines: [] }
            : null,
        });
        return true;
      } catch (err) {
        fail("Couldn't open plan", err);
        return false;
      } finally {
        set({ loading: false });
      }
    },

    async openShareCode(code) {
      try {
        const plan = await decodePlan(code);
        return await get().loadPlan(plan, { savedId: null, source: "shared", baseline: null });
      } catch (err) {
        fail("Couldn't open the shared plan", err instanceof ShareError ? err : String(err));
        return false;
      }
    },

    async openSaved(id) {
      const saved = storeDeps.storage.get(id);
      if (!saved) {
        fail("That saved plan no longer exists");
        return false;
      }
      return get().loadPlan(saved.plan, { savedId: saved.id, source: "saved" });
    },

    newPlan() {
      const { plan, timeline } = get();
      if (!timeline) return;
      const next = makeDefaultPlan(timeline.id, plan ?? undefined, timeline.partySize);
      set({ ...fresh, plan: next, savedId: null, savedPlan: null, source: "new", notice: null });
    },

    setPlanName(name) {
      const { plan } = get();
      const trimmed = name.trim().slice(0, 100);
      if (!plan || (plan.name ?? "") === trimmed) return;
      const { name: _old, ...rest } = plan;
      commit(trimmed ? { ...rest, name: trimmed } : rest);
    },

    saveToLibrary({ asCopy = false } = {}) {
      const { plan, timeline, savedId } = get();
      if (!plan) return false;
      const toSave = plan.name ? plan : { ...plan, name: `${timeline?.name ?? "Untitled"} plan` };
      try {
        const entry = storeDeps.storage.save(toSave, asCopy ? undefined : (savedId ?? undefined));
        if (toSave !== plan) commit(toSave);
        set({
          savedId: entry.id,
          savedPlan: toSave,
          source: "saved",
          notice: { variant: "success", title: `Saved "${entry.name}" to My plans`, lines: [] },
        });
        return true;
      } catch (err) {
        fail("Couldn't save the plan", err instanceof StorageError ? err : String(err));
        return false;
      }
    },

    deleteSaved(id) {
      try {
        storeDeps.storage.remove(id);
      } catch (err) {
        fail("Couldn't delete the plan", err);
        return;
      }
      if (get().savedId === id) set({ savedId: null, savedPlan: null, source: "new" });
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
      // An undefined value clears an override (back to the fight default).
      const settings = Object.fromEntries(
        Object.entries({ ...plan.settings, ...patch }).filter(([, v]) => v !== undefined),
      ) as PlanSettings;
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

    placeSkillAtCursor(skillId, casterSlot) {
      const { timeline, pinnedEventId, plan, pxPerSec } = get();
      const skill = CATALOG.byId.get(skillId);
      if (!timeline || !plan || !skill) return;
      const pinned = timeline.events.find((e) => e.id === pinnedEventId);
      // Floor onto the current grid so the skill lines up with the others and still lands before the hit.
      const tSec = pinned ? Math.max(-plan.settings.prepullSec, snapTo(pinned.tSec - KEYBOARD_LEAD_SEC, gridStep(pxPerSec), "floor")) : 0;
      get().upsertPlacement({ id: newPlacementId(), slot: casterSlot, skillId, tSec });
    },

    nudgeSelected(dt) {
      const { plan, selectedPlacementId } = get();
      const p = plan?.placements.find((x) => x.id === selectedPlacementId);
      if (!p) return;
      get().upsertPlacement({ ...p, tSec: Math.round((p.tSec + dt) * 10) / 10 });
    },

    retargetSelected(dir) {
      const { plan, selectedPlacementId } = get();
      const p = plan?.placements.find((x) => x.id === selectedPlacementId);
      const skill = p && CATALOG.byId.get(p.skillId);
      if (!p || !skill || !skill.effects.some((e) => e.target === "target")) return;
      const current = p.targetSlot ?? p.slot;
      const size = plan!.party.length;
      const next = (current + dir + size) % size;
      const { targetSlot: _old, ...rest } = p;
      get().upsertPlacement(next === p.slot ? rest : { ...rest, targetSlot: next });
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
