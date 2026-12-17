import { describe, expect, test } from "bun:test";
import { fmtRelative, fmtTime } from "../src/lib/format.ts";

describe("format", () => {
  test("fmtTime", () => {
    expect(fmtTime(-4.5)).toBe("-0:04.5");
    expect(fmtTime(75.25)).toBe("1:15.3");
  });

  test("fmtRelative", () => {
    const now = Date.UTC(2026, 0, 10, 12);
    expect(fmtRelative(now - 10_000, now, "en")).toBe("just now");
    expect(fmtRelative(now - 5 * 60_000, now, "en")).toBe("5 minutes ago");
    expect(fmtRelative(now - 3 * 3600_000, now, "en")).toBe("3 hours ago");
    expect(fmtRelative(now - 24 * 3600_000, now, "en")).toBe("yesterday");
    expect(fmtRelative(now - 400 * 24 * 3600_000, now, "en")).toBe("last year");
  });
});
