import { expect, test } from "bun:test";
import { validateTimelinesDir } from "../scripts/lib/validateData.ts";

test("committed data/timelines passes validation", async () => {
  const { errors } = await validateTimelinesDir(`${import.meta.dir}/../data/timelines`);
  expect(errors).toEqual([]);
});
