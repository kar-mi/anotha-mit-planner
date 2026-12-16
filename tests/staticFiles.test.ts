import { describe, expect, test } from "bun:test";
import { serveFrom } from "../scripts/staticFiles.ts";

const dataDir = `${import.meta.dir}/../data`;

describe("serveFrom", () => {
  test("serves a file inside the root", async () => {
    const res = await serveFrom(dataDir, "timelines/index.json");
    expect(res.status).toBe(200);
  });

  test("refuses path traversal", async () => {
    const res = await serveFrom(dataDir, "../package.json");
    expect(res.status).toBe(403);
  });

  test("returns 404 for missing files", async () => {
    const res = await serveFrom(dataDir, "timelines/nope.json");
    expect(res.status).toBe(404);
  });
});
