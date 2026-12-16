import { describe, expect, test } from "bun:test";
import { assetUrl } from "../src/lib/basePath.ts";

describe("assetUrl", () => {
  test("resolves under a GitHub Pages project sub-path", () => {
    expect(assetUrl("data/timelines/index.json", "https://u.github.io/anotha-mit-planner/")).toBe(
      "https://u.github.io/anotha-mit-planner/data/timelines/index.json",
    );
  });

  test("strips leading slashes so paths never escape the base", () => {
    expect(assetUrl("/data/x.json", "https://u.github.io/repo/#p=abc")).toBe(
      "https://u.github.io/repo/data/x.json",
    );
  });

  test("works at the root locally", () => {
    expect(assetUrl("data/x.json", "http://localhost:3000/")).toBe("http://localhost:3000/data/x.json");
  });
});
