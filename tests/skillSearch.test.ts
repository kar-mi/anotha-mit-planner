import { describe, expect, test } from "bun:test";
import { SKILLS_BY_ID } from "../data/jobs/index.ts";
import { CATALOG_ENTRIES, searchCatalog } from "../src/lib/skillSearch.ts";

const ids = (q: string, role?: Parameters<typeof searchCatalog>[1]) => searchCatalog(q, role).map((e) => e.skill.id);

describe("skills catalog search", () => {
  test("lists every skill exactly once", () => {
    const listed = CATALOG_ENTRIES.map((e) => e.skill.id);
    expect(new Set(listed).size).toBe(listed.length);
    expect(listed.length).toBe(SKILLS_BY_ID.size);
  });

  test("empty query returns everything", () => {
    expect(searchCatalog("").length).toBe(CATALOG_ENTRIES.length);
  });

  test("matches names case-insensitively", () => {
    expect(ids("HALLOWED")).toEqual(["hallowed-ground"]);
  });

  test("matches job abbreviations and names", () => {
    expect(ids("sch")).toContain("sacred-soil");
    expect(ids("scholar")).toContain("sacred-soil");
  });

  test("role actions belong to every job of the role", () => {
    const reprisal = CATALOG_ENTRIES.find((e) => e.skill.id === "reprisal")!;
    expect(reprisal.role).toBe("tank");
    expect(reprisal.jobs).toEqual(["PLD", "WAR", "DRK", "GNB"]);
    expect(ids("gunbreaker")).toContain("reprisal");
  });

  test("every term must match", () => {
    const both = searchCatalog("party shield");
    expect(both.length).toBeGreaterThan(0);
    for (const e of both) expect(e.haystack).toContain("party");
  });

  test("role filter", () => {
    const healers = searchCatalog("", "healer");
    expect(healers.length).toBeGreaterThan(0);
    expect(healers.every((e) => ["WHM", "SCH", "AST", "SGE"].includes(e.jobs[0]!))).toBe(true);
    expect(ids("hallowed", "healer")).toEqual([]);
  });
});
