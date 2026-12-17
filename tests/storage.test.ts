import { describe, expect, test } from "bun:test";
import { createPlanStorage, memoryStore, STORAGE_KEYS, StorageError } from "../src/lib/storage.ts";
import { makePlan } from "./fixtures.ts";

describe("plan storage", () => {
  test("save, update, list (newest first), remove", () => {
    let t = 1000;
    const st = createPlanStorage(memoryStore(), () => t++);
    const a = st.save(makePlan({ name: "A" }));
    const b = st.save(makePlan({ name: "B" }));
    expect(st.list().map((p) => p.name)).toEqual(["B", "A"]);
    st.save(makePlan({ name: "A2" }), a.id);
    expect(st.list().map((p) => p.name)).toEqual(["A2", "B"]);
    expect(st.get(a.id)?.name).toBe("A2");
    st.remove(b.id);
    expect(st.list().map((p) => p.id)).toEqual([a.id]);
  });

  test("unnamed plans get a default name", () => {
    const st = createPlanStorage(memoryStore());
    expect(st.save(makePlan()).name).toBe("Untitled plan");
  });

  test("skips corrupt entries instead of failing", () => {
    const kv = memoryStore();
    const st = createPlanStorage(kv);
    st.save(makePlan({ name: "good" }));
    const raw = JSON.parse(kv.getItem(STORAGE_KEYS.plans)!);
    raw.push({ id: "x", name: "bad", updatedAt: 1, plan: { nope: true } }, "junk");
    kv.setItem(STORAGE_KEYS.plans, JSON.stringify(raw));
    expect(st.list().map((p) => p.name)).toEqual(["good"]);
    kv.setItem(STORAGE_KEYS.plans, "{not json");
    expect(st.list()).toEqual([]);
  });

  test("draft round-trip and validation", () => {
    const kv = memoryStore();
    const st = createPlanStorage(kv);
    expect(st.loadDraft()).toBeNull();
    const draft = { plan: makePlan({ name: "d" }), savedId: null, source: "shared" as const };
    st.saveDraft(draft);
    expect(st.loadDraft()).toEqual(draft);
    kv.setItem(STORAGE_KEYS.draft, JSON.stringify({ plan: { bad: 1 }, savedId: null, source: "new" }));
    expect(st.loadDraft()).toBeNull();
    st.clearDraft();
    expect(kv.getItem(STORAGE_KEYS.draft)).toBeNull();
  });

  test("quota errors become a readable StorageError", () => {
    const kv = memoryStore();
    kv.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    const st = createPlanStorage(kv);
    expect(() => st.save(makePlan())).toThrow(StorageError);
    expect(() => st.save(makePlan())).toThrow("storage is full");
  });
});
