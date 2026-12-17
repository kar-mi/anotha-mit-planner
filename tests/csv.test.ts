import { describe, expect, test } from "bun:test";
import { computeTimeline } from "../shared/mitigation.ts";
import { csvField, resultsToCsv } from "../src/lib/csv.ts";
import { makePlan, makeTimeline } from "./fixtures.ts";
import { testCatalog } from "./catalog.ts";

describe("csv", () => {
  test("csvField quotes only when needed", () => {
    expect(csvField("plain")).toBe("plain");
    expect(csvField(12.5)).toBe("12.5");
    expect(csvField('a "b", c')).toBe('"a ""b"", c"');
    expect(csvField("line\nbreak")).toBe('"line\nbreak"');
  });

  test("one row per damaging event per target", () => {
    const timeline = makeTimeline(); // raidwide (8 targets) + MT buster (1 target)
    timeline.events.push({ id: "info-1", tSec: 50, name: "Info", kind: "info", targets: "none" });
    const plan = makePlan({ placements: [{ id: "a", slot: 0, skillId: "rep", tSec: 5 }] });
    const csv = resultsToCsv(computeTimeline(timeline, plan, testCatalog), plan);
    const lines = csv.trimEnd().split("\r\n");
    expect(lines).toHaveLength(1 + 8 + 1);
    expect(lines[0]).toStartWith("time_sec,ability,kind");
    const first = lines[1]!.split(",");
    expect(first.slice(0, 7)).toEqual(["10", "Raidwide", "raidwide", "magical", "false", "1", "PLD"]);
    expect(lines[1]).toContain(",120000,10.00,Rep 10%,108000,");
    expect(lines.at(-1)).toStartWith("30,Buster,tankbuster,physical,false,1,PLD,300000");
  });
});
