import { describe, expect, test } from "bun:test";
import { formatHash, parseHash, shareUrl } from "../src/lib/hashRoute.ts";

describe("hash routes", () => {
  test("parse and format", () => {
    expect(parseHash("")).toEqual({});
    expect(parseHash("#f=dancing-mad-p1")).toEqual({ fight: "dancing-mad-p1" });
    expect(parseHash("#p=abc_-123")).toEqual({ share: "abc_-123" });
    expect(parseHash("f=a&p=b")).toEqual({ fight: "a", share: "b" });
    expect(formatHash({ fight: "x" })).toBe("#f=x");
    expect(formatHash({})).toBe("");
    expect(parseHash(formatHash({ fight: "a b", share: "c" }))).toEqual({ fight: "a b", share: "c" });
  });

  test("shareUrl keeps the Pages base path and replaces the hash", () => {
    expect(shareUrl("CODE", "https://kar-mi.github.io/anotha-mit-planner/#f=old")).toBe(
      "https://kar-mi.github.io/anotha-mit-planner/#p=CODE",
    );
  });
});
