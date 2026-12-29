import { readdir } from "node:fs/promises";
import { basename, join } from "node:path";
import type * as z from "zod/mini";
import { mergeManualEvents } from "../../shared/manualEvents.ts";
import { ManualEventsSchema, TimelineIndexSchema, TimelineSchema } from "../../shared/schema.ts";

function formatIssues(file: string, error: z.core.$ZodError): string[] {
  return error.issues.map((i) => `${file}: ${i.path.join(".") || "(root)"}: ${i.message}`);
}

async function readJson(path: string): Promise<{ ok: true; value: unknown } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await Bun.file(path).json() };
  } catch (err) {
    return { ok: false, error: `${basename(path)}: invalid JSON (${String(err)})` };
  }
}

export interface ValidationResult {
  errors: string[];
  /** Non-fatal: e.g. placeholder data that still needs real values. */
  warnings: string[];
}

/**
 * Validate data/timelines: index.json and every <id>.json against the shared
 * schemas, plus cross-file consistency (filenames, index membership, categories).
 * Returns a list of human-readable errors; empty means valid.
 */
export async function validateTimelinesDir(dir: string): Promise<ValidationResult> {
  const errors: string[] = [];
  const warnings: string[] = [];

  const indexRaw = await readJson(join(dir, "index.json"));
  if (!indexRaw.ok) return { errors: [indexRaw.error], warnings };
  const index = TimelineIndexSchema.safeParse(indexRaw.value);
  if (!index.success) return { errors: formatIssues("index.json", index.error), warnings };

  const listed = new Map<string, string>(); // timeline id -> category id
  for (const cat of index.data.categories) {
    for (const t of cat.timelines) {
      if (listed.has(t.id)) errors.push(`index.json: timeline "${t.id}" listed more than once`);
      listed.set(t.id, cat.id);
    }
  }

  const files = (await readdir(dir)).filter((f) => f.endsWith(".json") && f !== "index.json");
  const manualFiles = new Set((await readdir(join(dir, "manual")).catch(() => [])).filter((f) => f.endsWith(".json")));
  const found = new Set<string>();

  for (const file of files) {
    const raw = await readJson(join(dir, file));
    if (!raw.ok) {
      errors.push(raw.error);
      continue;
    }
    const parsed = TimelineSchema.safeParse(raw.value);
    if (!parsed.success) {
      errors.push(...formatIssues(file, parsed.error));
      continue;
    }
    const tl = parsed.data;
    found.add(tl.id);
    if (tl.manualEvents) {
      const manualRaw = await readJson(join(dir, "manual", file));
      const manual = manualRaw.ok ? ManualEventsSchema.safeParse(manualRaw.value) : undefined;
      if (!manualRaw.ok) errors.push(`manual/${manualRaw.error}`);
      else if (!manual!.success) errors.push(...formatIssues(`manual/${file}`, manual!.error));
      else {
        if (manual!.data.id !== tl.id) errors.push(`manual/${file}: id "${manual!.data.id}" does not match filename`);
        // Catches ids used in both files and events past the end.
        const merged = TimelineSchema.safeParse(mergeManualEvents(tl, manual!.data));
        if (!merged.success) errors.push(...formatIssues(`${file} + manual/${file}`, merged.error));
      }
      manualFiles.delete(file);
    }
    const placeholders = tl.events.filter((e) => e.placeholder).length;
    if (placeholders > 0) warnings.push(`${file}: ${placeholders}/${tl.events.length} events have placeholder damage`);
    if (`${tl.id}.json` !== file) errors.push(`${file}: id "${tl.id}" does not match filename`);
    const cat = listed.get(tl.id);
    if (cat === undefined) errors.push(`${file}: not listed in index.json`);
    else if (cat !== tl.category) errors.push(`${file}: category "${tl.category}" but index.json lists it under "${cat}"`);
  }

  for (const file of manualFiles) errors.push(`manual/${file}: not used; ${file} needs "manualEvents": true`);
  for (const id of listed.keys()) {
    if (!found.has(id) && !files.includes(`${id}.json`)) errors.push(`index.json: "${id}" has no ${id}.json`);
  }

  return { errors, warnings };
}
