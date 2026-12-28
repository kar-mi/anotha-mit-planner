import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { DEFAULT_LIGHT_PARTY, makeDefaultPlan, storeDeps, usePlanStore } from "../src/state/planStore.ts";
import { makeTimeline } from "./fixtures.ts";

const store = () => usePlanStore.getState();

beforeEach(() => {
  const timeline = makeTimeline({ durationSec: 300 });
  usePlanStore.setState({ timeline, plan: makeDefaultPlan(timeline.id), past: [], future: [], notice: null, selectedPlacementId: null });
});

describe("planStore", () => {
  test("upsertPlacement accepts valid and rejects conflicting placements", () => {
    expect(store().upsertPlacement({ id: "a", slot: 0, skillId: "reprisal", tSec: 5 })).toEqual([]);
    const v = store().upsertPlacement({ id: "b", slot: 0, skillId: "reprisal", tSec: 20 });
    expect(v.map((x) => x.code)).toEqual(["cooldown"]);
    expect(store().plan!.placements.map((p) => p.id)).toEqual(["a"]);
    expect(store().notice?.variant).toBe("critical");
  });

  test("moving a placement keeps one copy", () => {
    store().upsertPlacement({ id: "a", slot: 0, skillId: "reprisal", tSec: 5 });
    store().upsertPlacement({ id: "a", slot: 0, skillId: "reprisal", tSec: 50 });
    expect(store().plan!.placements).toEqual([{ id: "a", slot: 0, skillId: "reprisal", tSec: 50 }]);
  });

  test("setSettings: lowering prepull drops earlier placements; undo restores", () => {
    store().upsertPlacement({ id: "early", slot: 0, skillId: "reprisal", tSec: -8 });
    store().upsertPlacement({ id: "late", slot: 0, skillId: "rampart", tSec: 10 });
    store().setSettings({ prepullSec: 5 });
    expect(store().plan!.settings.prepullSec).toBe(5);
    expect(store().plan!.placements.map((p) => p.id)).toEqual(["late"]);
    expect(store().notice?.title).toContain("Removed 1");
    store().undo();
    expect(store().plan!.settings.prepullSec).toBe(10);
    expect(store().plan!.placements.map((p) => p.id).sort()).toEqual(["early", "late"]);
    store().redo();
    expect(store().plan!.settings.prepullSec).toBe(5);
  });

  test("setSettings keeps other settings", () => {
    store().setSettings({ shieldPotencyToHp: 42 });
    expect(store().plan!.settings).toEqual({ prepullSec: 10, shieldPotencyToHp: 42 });
  });

  test("setSettings with undefined clears an override (back to the fight default)", () => {
    store().setSettings({ shieldPotencyToHp: 42, tankPotencyToHp: 30 });
    store().setSettings({ shieldPotencyToHp: undefined });
    expect(store().plan!.settings).toEqual({ prepullSec: 10, tankPotencyToHp: 30 });
  });

  test("new plans leave potency conversions to the fight", () => {
    expect(store().plan!.settings).toEqual({ prepullSec: 10 });
  });

  test("changing job removes skills the new job can't use", () => {
    store().upsertPlacement({ id: "a", slot: 0, skillId: "guardian", tSec: 5 });
    store().upsertPlacement({ id: "b", slot: 0, skillId: "reprisal", tSec: 5 });
    store().setJob(0, "WAR");
    expect(store().plan!.placements.map((p) => p.id)).toEqual(["b"]);
  });
});

describe("party size", () => {
  const light = makeTimeline({ id: "light-fight", partySize: 4 });
  const full = makeTimeline({ id: "full-fight" });
  const original = storeDeps.fetchTimeline;
  beforeEach(() => {
    usePlanStore.setState({ index: null });
    storeDeps.fetchTimeline = async (id) => (id === light.id ? light : full);
  });
  afterEach(() => {
    storeDeps.fetchTimeline = original;
  });

  test("switching between 4- and 8-player fights swaps the party and keeps a valid slot", async () => {
    store().selectSlot(6);
    await store().selectFight(light.id);
    expect(store().plan!.party.map((m) => m.job)).toEqual(DEFAULT_LIGHT_PARTY);
    expect(store().selectedSlot).toBe(0);
    store().setJob(1, "WHM");
    store().newPlan();
    expect(store().plan!.party[1]!.job).toBe("WHM");
    await store().selectFight(full.id);
    expect(store().plan!.party).toHaveLength(8);
  });

  test("a plan with the wrong party size is refused", async () => {
    expect(await store().loadPlan(makeDefaultPlan(light.id), { source: "shared" })).toBe(false);
    expect(store().notice?.title).toContain("needs 4");
  });

  test("retargeting wraps at the party size", async () => {
    await store().selectFight(light.id);
    store().upsertPlacement({ id: "a", slot: 0, skillId: "intervention", tSec: 5, targetSlot: 3 });
    store().retargetSelected(1);
    expect(store().plan!.placements[0]!.targetSlot).toBeUndefined();
  });
});

describe("keyboard placement", () => {
  test("placeSkillAtCursor: at 0:00, or 2s before the pinned event", () => {
    store().placeSkillAtCursor("reprisal", 0);
    expect(store().plan!.placements.map((p) => p.tSec)).toEqual([0]);
    store().clearPlacements();
    usePlanStore.setState({ pinnedEventId: "buster-1" }); // at 30s in the fixture
    store().placeSkillAtCursor("rampart", 0);
    expect(store().plan!.placements.map((p) => p.tSec)).toEqual([28]);
    usePlanStore.setState({ pinnedEventId: null });
  });

  test("nudgeSelected moves the selection and respects validation", () => {
    store().upsertPlacement({ id: "a", slot: 0, skillId: "reprisal", tSec: 5 });
    store().upsertPlacement({ id: "b", slot: 0, skillId: "reprisal", tSec: 70 });
    store().selectPlacement("a");
    store().nudgeSelected(0.1);
    store().nudgeSelected(0.1);
    expect(store().plan!.placements.find((p) => p.id === "a")!.tSec).toBe(5.2);
    store().nudgeSelected(20); // would be within b's cooldown
    expect(store().plan!.placements.find((p) => p.id === "a")!.tSec).toBe(5.2);
    expect(store().notice?.variant).toBe("critical");
  });

  test("retargetSelected cycles targeted skills only", () => {
    store().upsertPlacement({ id: "i", slot: 0, skillId: "intervention", tSec: 5, targetSlot: 1 });
    store().selectPlacement("i");
    store().retargetSelected(1);
    expect(store().plan!.placements[0]!.targetSlot).toBe(2);
    store().retargetSelected(-1);
    store().retargetSelected(-1);
    expect(store().plan!.placements[0]!.targetSlot).toBeUndefined(); // back on the caster
    store().upsertPlacement({ id: "r", slot: 0, skillId: "reprisal", tSec: 5 });
    store().retargetSelected(1);
    expect(store().plan!.placements.find((p) => p.id === "r")!.targetSlot).toBeUndefined();
  });
});
