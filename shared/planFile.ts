/**
 * JSON plan files, for backups and moving plans between devices.
 *
 * Format: { format: "anotha-mit-planner", version: 1, exportedAt, plans: Plan[] }.
 * The importer also accepts a bare Plan object.
 */
import * as z from "zod/mini";
import { PlanSchema } from "./schema.ts";
import type { Plan } from "./types.ts";

export const PLAN_FILE_FORMAT = "anotha-mit-planner";
export const PLAN_FILE_VERSION = 1;
const MAX_FILE_CHARS = 5 * 1024 * 1024;

const PlanFileSchema = z.object({
  format: z.literal(PLAN_FILE_FORMAT),
  version: z.literal(PLAN_FILE_VERSION),
  exportedAt: z.optional(z.string()),
  plans: z.array(z.unknown()).check(z.minLength(1), z.maxLength(1000)),
});

export class PlanFileError extends Error {
  override name = "PlanFileError";
}

export function toPlanFile(plans: readonly Plan[], now = new Date()): string {
  return JSON.stringify(
    { format: PLAN_FILE_FORMAT, version: PLAN_FILE_VERSION, exportedAt: now.toISOString(), plans },
    null,
    2,
  );
}

/** Parse a plan file. Throws PlanFileError with a readable message. */
export function parsePlanFile(text: string): Plan[] {
  if (text.length > MAX_FILE_CHARS) throw new PlanFileError("File is too large to be a plan file");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new PlanFileError("File is not valid JSON");
  }
  const file = PlanFileSchema.safeParse(json);
  const raw = file.success ? file.data.plans : [json];
  if (!file.success && (typeof json !== "object" || json === null || !("placements" in json))) {
    const fmt = (json as { format?: unknown } | null)?.format;
    throw new PlanFileError(
      fmt === PLAN_FILE_FORMAT ? "Plan file is from a newer or unknown version" : "File is not a mitigation plan",
    );
  }
  return raw.map((p, i) => {
    const r = PlanSchema.safeParse(p);
    if (!r.success) {
      const issue = r.error.issues[0];
      const where = issue?.path.length ? ` at ${issue.path.join(".")}` : "";
      throw new PlanFileError(`Plan ${i + 1} is invalid${where}: ${issue?.message ?? "unknown error"}`);
    }
    return r.data;
  });
}

export function planFileName(name: string | undefined, fallback = "plan"): string {
  const base = (name ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || fallback;
  return `${base}.json`;
}
