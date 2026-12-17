import { beforeEach, describe, expect, test } from "bun:test";
import { encodePlan } from "../shared/share.ts";
import type { Timeline, TimelineIndex } from "../shared/types.ts";
import { createPlanStorage, memoryStore } from "../src/lib/storage.ts";
import { storeDeps, usePlanStore } from "../src/state/planStore.ts";
import { makePlan, makeTimeline } from "./fixtures.ts";

const store = () => usePlanStore.getState();

const fights: Record<string, Timeline> = {
  "fight-a": makeTimeline({ id: "fight-a", name: "Fight A" }),
  "fight-b": makeTimeline({ id: "fight-b", name: "Fight B" }),
};
const index: TimelineIndex = {
  categories: [{ id: "test", name: "Test", timelines: Object.values(fights).map((t) => ({ id: t.id, name: t.name })) }],
} as TimelineIndex;

beforeEach(() => {
  storeDeps.storage = createPlanStorage(memoryStore());
  storeDeps.fetchTimelineIndex = async () => index;
  storeDeps.fetchTimeline = async (id) => {
    const t = fights[id];
    if (!t) throw new Error(`HTTP 404 ${id}`);
    return t;
  };
  usePlanStore.setState({
    index: null, timeline: null, plan: null, error: null, notice: null,
    past: [], future: [], savedId: null, savedPlan: null, source: "new",
  });
});

const reprisal = (tSec: number, id = `r${tSec}`) => ({ id, slot: 0, skillId: "reprisal", tSec });

describe("legacy plans", () => {
  test("the old 50 HP/potency default is dropped on load so the fight's default applies", async () => {
    await store().loadPlan(makePlan({ timelineId: "fight-a", settings: { prepullSec: 10, shieldPotencyToHp: 50 } }), { source: "saved" });
    expect(store().plan!.settings).toEqual({ prepullSec: 10 });
    await store().loadPlan(makePlan({ timelineId: "fight-a", settings: { prepullSec: 10, shieldPotencyToHp: 64 } }), { source: "saved" });
    expect(store().plan!.settings).toEqual({ prepullSec: 10, shieldPotencyToHp: 64 });
  });
});

describe("startup (init)", () => {
  test("no draft, no hash: opens the first fight with a new plan", async () => {
    await store().init();
    expect(store().timeline?.id).toBe("fight-a");
    expect(store().source).toBe("new");
  });

  test("#f= picks the fight", async () => {
    await store().init({ fightId: "fight-b" });
    expect(store().timeline?.id).toBe("fight-b");
  });

  test("restores the autosaved draft", async () => {
    storeDeps.storage.saveDraft({ plan: makePlan({ timelineId: "fight-b", placements: [reprisal(5)] }), savedId: null, source: "new" });
    await store().init();
    expect(store().timeline?.id).toBe("fight-b");
    expect(store().plan?.placements).toHaveLength(1);
  });

  test("a draft that matches its saved entry is not marked modified", async () => {
    const plan = makePlan({ timelineId: "fight-a", name: "Mine", placements: [reprisal(5)] });
    const saved = storeDeps.storage.save(plan);
    storeDeps.storage.saveDraft({ plan, savedId: saved.id, source: "saved" });
    await store().init();
    expect(store().savedId).toBe(saved.id);
    expect(store().plan).toBe(store().savedPlan);

    storeDeps.storage.saveDraft({ plan: { ...plan, placements: [] }, savedId: saved.id, source: "saved" });
    await store().init();
    expect(store().plan).not.toBe(store().savedPlan);
  });

  test("a share link wins over the draft, and unsaved draft work is kept in My plans", async () => {
    storeDeps.storage.saveDraft({ plan: makePlan({ timelineId: "fight-a", placements: [reprisal(5)] }), savedId: null, source: "new" });
    const shared = makePlan({ timelineId: "fight-b", name: "Theirs", placements: [reprisal(40), reprisal(100)] });
    await store().init({ shareCode: await encodePlan(shared) });
    expect(store().timeline?.id).toBe("fight-b");
    expect(store().plan?.name).toBe("Theirs");
    expect(store().source).toBe("shared");
    expect(store().savedId).toBeNull();
    expect(storeDeps.storage.list().map((p) => p.name)).toEqual(["Untitled plan (recovered draft)"]);
  });

  test("a broken share link falls back to the draft with an error notice", async () => {
    storeDeps.storage.saveDraft({ plan: makePlan({ timelineId: "fight-b" }), savedId: null, source: "new" });
    await store().init({ shareCode: "garbage" });
    expect(store().timeline?.id).toBe("fight-b");
    expect(store().notice?.title).toContain("Couldn't open the shared plan");
  });
});

describe("loading plans", () => {
  test("rejects plans for unknown fights", async () => {
    await store().init();
    expect(await store().loadPlan(makePlan({ timelineId: "nope" }), { source: "file" })).toBe(false);
    expect(store().notice?.variant).toBe("critical");
    expect(store().timeline?.id).toBe("fight-a");
  });

  test("drops skills the party can't use", async () => {
    await store().init();
    const plan = makePlan({
      timelineId: "fight-a",
      placements: [reprisal(5), { id: "x", slot: 0, skillId: "no-such-skill", tSec: 5 }, { id: "y", slot: 4, skillId: "rampart", tSec: 5 }],
    });
    expect(await store().loadPlan(plan, { source: "file", baseline: null })).toBe(true);
    expect(store().plan?.placements.map((p) => p.id)).toEqual(["r5"]);
    expect(store().notice?.title).toContain("Removed 2");
  });
});

describe("My plans", () => {
  test("save links the plan, edits mark it modified, save again updates in place", async () => {
    await store().init();
    expect(store().saveToLibrary()).toBe(true);
    const id = store().savedId!;
    expect(store().plan?.name).toBe("Fight A plan");
    expect(store().plan).toBe(store().savedPlan);

    store().upsertPlacement(reprisal(5));
    expect(store().plan).not.toBe(store().savedPlan);
    store().undo();
    expect(store().plan).toBe(store().savedPlan); // back to the saved state

    store().upsertPlacement(reprisal(5));
    store().saveToLibrary();
    expect(store().savedId).toBe(id);
    expect(storeDeps.storage.list()).toHaveLength(1);
    expect(storeDeps.storage.get(id)?.plan.placements).toHaveLength(1);
  });

  test("save as copy creates a second entry", async () => {
    await store().init();
    store().saveToLibrary();
    const first = store().savedId;
    store().saveToLibrary({ asCopy: true });
    expect(store().savedId).not.toBe(first);
    expect(storeDeps.storage.list()).toHaveLength(2);
  });

  test("open a saved plan, rename, delete unlinks", async () => {
    await store().init();
    const saved = storeDeps.storage.save(makePlan({ timelineId: "fight-b", name: "B plan", placements: [reprisal(7)] }));
    expect(await store().openSaved(saved.id)).toBe(true);
    expect(store().timeline?.id).toBe("fight-b");
    expect(store().source).toBe("saved");

    store().setPlanName("  Renamed  ");
    expect(store().plan?.name).toBe("Renamed");
    store().setPlanName("");
    expect(store().plan?.name).toBeUndefined();

    store().deleteSaved(saved.id);
    expect(store().savedId).toBeNull();
    expect(storeDeps.storage.list()).toEqual([]);
  });

  test("newPlan keeps the party but clears skills and the saved link", async () => {
    await store().init();
    store().setJob(0, "DRK");
    store().upsertPlacement({ id: "a", slot: 0, skillId: "reprisal", tSec: 5 });
    store().saveToLibrary();
    store().newPlan();
    expect(store().plan?.placements).toEqual([]);
    expect(store().plan?.party[0]?.job).toBe("DRK");
    expect(store().savedId).toBeNull();
  });
});
