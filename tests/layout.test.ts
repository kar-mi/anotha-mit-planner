import { describe, expect, test } from "bun:test";
import { clippedWidth, gridStep, phaseSpans, snapTo } from "../src/components/Timeline/layout.ts";
import { layoutMarkers, MARKER_SIZE } from "../src/lib/eventMarkers.ts";
import type { TimelineEvent } from "../shared/types.ts";

describe("gridStep", () => {
  test("default zoom snaps to whole seconds; finer when zoomed in, coarser when zoomed out", () => {
    expect(gridStep(2)).toBe(5);
    expect(gridStep(4)).toBe(2);
    expect(gridStep(8)).toBe(1);
    expect(gridStep(12)).toBe(0.5);
    expect(gridStep(40)).toBe(0.5);
  });
});

describe("snapTo", () => {
  test("rounds to the nearest step", () => {
    expect(snapTo(12.4, 1)).toBe(12);
    expect(snapTo(12.6, 1)).toBe(13);
    expect(snapTo(12.3, 0.5)).toBe(12.5);
    expect(snapTo(-3.2, 1)).toBe(-3);
    expect(snapTo(7, 5)).toBe(5);
  });

  test("floor mode never moves later", () => {
    expect(snapTo(27.9, 1, "floor")).toBe(27);
    expect(snapTo(28, 1, "floor")).toBe(28);
    expect(snapTo(28.2, 0.5, "floor")).toBe(28);
    expect(snapTo(-2.5, 1, "floor")).toBe(-3);
  });
});

describe("clippedWidth", () => {
  test("cuts spans off at the end of the fight", () => {
    expect(clippedWidth(10, 30, 100, 2)).toBe(40);
    expect(clippedWidth(90, 510, 100, 2)).toBe(20);
    expect(clippedWidth(100, 120, 100, 2)).toBe(0);
    expect(clippedWidth(110, 120, 100, 2)).toBe(0);
  });
});

describe("phaseSpans", () => {
  test("no phases", () => {
    expect(phaseSpans(undefined, 100)).toEqual([]);
    expect(phaseSpans([], 100)).toEqual([]);
  });

  test("each phase ends where the next starts; the last ends with the timeline", () => {
    expect(phaseSpans([{ name: "P1", startSec: 0 }, { name: "P2", startSec: 60 }], 100)).toEqual([
      { name: "P1", startSec: 0, endSec: 60 },
      { name: "P2", startSec: 60, endSec: 100 },
    ]);
  });

  test("phases starting at or after the end are skipped", () => {
    expect(phaseSpans([{ name: "P1", startSec: 0 }, { name: "P2", startSec: 100 }], 100)).toEqual([{ name: "P1", startSec: 0, endSec: 100 }]);
  });
});

describe("layoutMarkers", () => {
  const ev = (id: string, name = id): TimelineEvent => ({ id, tSec: 0, name, kind: "raidwide", targets: "party" });

  test("spaced markers share row 0 and show names that fit", () => {
    const out = layoutMarkers([
      { event: ev("a", "Hit"), n: 1, x: 0 },
      { event: ev("b", "Hit"), n: 2, x: 200 },
    ]);
    expect(out.map((m) => m.row)).toEqual([0, 0]);
    expect(out.map((m) => m.showName)).toEqual([true, true]);
  });

  test("overlapping markers move to row 1; names that don't fit are hidden", () => {
    const out = layoutMarkers([
      { event: ev("a", "A very long ability name"), n: 1, x: 0 },
      { event: ev("b"), n: 2, x: MARKER_SIZE / 2 },
      { event: ev("c"), n: 3, x: 60 },
    ]);
    expect(out.map((m) => m.row)).toEqual([0, 1, 0]);
    expect(out[0]!.showName).toBe(false);
  });
});
