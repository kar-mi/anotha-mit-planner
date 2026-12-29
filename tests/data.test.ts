import { describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateTimelinesDir } from "../scripts/lib/validateData.ts";
import { mergeManualEvents } from "../shared/manualEvents.ts";
import { makeTimeline } from "./fixtures.ts";

test("committed data/timelines passes validation", async () => {
  const { errors } = await validateTimelinesDir(`${import.meta.dir}/../data/timelines`);
  expect(errors).toEqual([]);
});

describe("manual events", () => {
  const event = (id: string, tSec: number) => ({ id, tSec, name: id, kind: "raidwide" as const, targets: "party" as const });
  const base = { ...makeTimeline({ id: "fight", category: "cat", durationSec: 60 }), events: [event("a", 10), event("b", 20)], manualEvents: true as const };

  test("merge in time order and can extend the fight", () => {
    const merged = mergeManualEvents(base, { id: "fight", durationSec: 90, events: [event("dot", 10), event("enrage", 85)] });
    expect(merged.events.map((e) => e.id)).toEqual(["a", "dot", "b", "enrage"]);
    expect(merged.durationSec).toBe(90);
    expect(mergeManualEvents(base, { id: "fight", events: [] }).durationSec).toBe(60);
  });

  test("validation catches missing, clashing and unused files", async () => {
    const dir = await mkdtemp(join(tmpdir(), "timelines-"));
    const write = (file: string, value: unknown) => Bun.write(join(dir, file), JSON.stringify(value));
    try {
      await write("index.json", { categories: [{ id: "cat", name: "Cat", timelines: [{ id: "fight", name: "Fight" }] }] });
      await write("fight.json", base);
      expect((await validateTimelinesDir(dir)).errors.join()).toContain("manual/fight.json: invalid JSON");
      await write("manual/fight.json", { id: "fight", events: [event("a", 30)] });
      expect((await validateTimelinesDir(dir)).errors.join()).toContain('duplicate event id "a"');
      await write("manual/fight.json", { id: "fight", events: [event("c", 30)] });
      expect((await validateTimelinesDir(dir)).errors).toEqual([]);
      await write("fight.json", { ...base, manualEvents: undefined });
      expect((await validateTimelinesDir(dir)).errors.join()).toContain("not used");
    } finally {
      await rm(dir, { recursive: true });
    }
  });
});
