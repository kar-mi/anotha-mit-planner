/**
 * Browser persistence: the "My plans" library and the autosaved working draft.
 * Everything is validated on read; corrupt entries are skipped, never thrown.
 */
import * as z from "zod/mini";
import { PlanSchema } from "../../shared/schema.ts";
import type { Plan } from "../../shared/types.ts";

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const STORAGE_KEYS = { plans: "amp.plans.v1", draft: "amp.draft.v1" } as const;

export const PLAN_SOURCES = ["new", "saved", "shared", "file"] as const;
export type PlanSource = (typeof PLAN_SOURCES)[number];

const SavedPlanSchema = z.object({
  id: z.string().check(z.minLength(1)),
  name: z.string(),
  updatedAt: z.number(),
  plan: z.unknown(),
});
export interface SavedPlan {
  id: string;
  name: string;
  updatedAt: number;
  plan: Plan;
}

const DraftSchema = z.object({
  plan: PlanSchema,
  savedId: z.nullable(z.string()),
  source: z.enum(PLAN_SOURCES),
});
export type Draft = z.infer<typeof DraftSchema>;

export class StorageError extends Error {
  override name = "StorageError";
}

export function memoryStore(): KeyValueStore {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}

/** localStorage, or an in-memory stand-in where it is unavailable (tests, some private modes). */
function defaultStore(): KeyValueStore {
  try {
    const ls = globalThis.localStorage;
    const probe = "amp.probe";
    ls.setItem(probe, "1");
    ls.removeItem(probe);
    return ls;
  } catch {
    return memoryStore();
  }
}

function readJson(kv: KeyValueStore, key: string): unknown {
  try {
    const raw = kv.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeJson(kv: KeyValueStore, key: string, value: unknown) {
  try {
    kv.setItem(key, JSON.stringify(value));
  } catch (err) {
    throw new StorageError(
      err instanceof DOMException && err.name === "QuotaExceededError"
        ? "Browser storage is full. Export and delete some plans, then try again."
        : `Couldn't write to browser storage: ${String(err)}`,
    );
  }
}

export function createPlanStorage(kv: KeyValueStore = defaultStore(), now: () => number = Date.now) {
  const readAll = (): SavedPlan[] => {
    const raw = readJson(kv, STORAGE_KEYS.plans);
    if (!Array.isArray(raw)) return [];
    const out: SavedPlan[] = [];
    for (const entry of raw) {
      const e = SavedPlanSchema.safeParse(entry);
      if (!e.success) continue;
      const plan = PlanSchema.safeParse(e.data.plan);
      if (plan.success) out.push({ ...e.data, plan: plan.data });
    }
    return out;
  };

  return {
    /** Saved plans, most recently updated first. */
    list(): SavedPlan[] {
      return readAll().sort((a, b) => b.updatedAt - a.updatedAt);
    },
    get(id: string): SavedPlan | undefined {
      return readAll().find((p) => p.id === id);
    },
    /** Insert (no id / unknown id) or update a saved plan. */
    save(plan: Plan, id?: string): SavedPlan {
      const all = readAll();
      const entry: SavedPlan = {
        id: id ?? crypto.randomUUID(),
        name: plan.name?.trim() || "Untitled plan",
        updatedAt: now(),
        plan,
      };
      const i = all.findIndex((p) => p.id === entry.id);
      if (i >= 0) all[i] = entry;
      else all.push(entry);
      writeJson(kv, STORAGE_KEYS.plans, all);
      return entry;
    },
    remove(id: string) {
      writeJson(kv, STORAGE_KEYS.plans, readAll().filter((p) => p.id !== id));
    },
    loadDraft(): Draft | null {
      const d = DraftSchema.safeParse(readJson(kv, STORAGE_KEYS.draft));
      return d.success ? d.data : null;
    },
    saveDraft(draft: Draft) {
      writeJson(kv, STORAGE_KEYS.draft, draft);
    },
    clearDraft() {
      kv.removeItem(STORAGE_KEYS.draft);
    },
  };
}

export type PlanStorage = ReturnType<typeof createPlanStorage>;
