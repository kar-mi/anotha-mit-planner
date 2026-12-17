/** Browser glue for JSON plan files (format lives in shared/planFile.ts). */
import { parsePlanFile, PlanFileError, planFileName, toPlanFile } from "../../shared/planFile.ts";
import type { Plan } from "../../shared/types.ts";
import { storeDeps, usePlanStore } from "../state/planStore.ts";
import { downloadText } from "./download.ts";

export function exportPlans(plans: readonly Plan[], filename: string) {
  downloadText(filename, toPlanFile(plans), "application/json");
}

export function exportCurrentPlan() {
  const { plan } = usePlanStore.getState();
  if (plan) exportPlans([plan], planFileName(plan.name, plan.timelineId));
}

/**
 * Import a plan file. One plan opens as an unsaved copy; several are added to
 * My plans. Returns the number of plans imported (0 on failure, with a notice).
 */
export async function importPlanFile(file: File): Promise<number> {
  const s = usePlanStore.getState();
  let plans: Plan[];
  try {
    plans = parsePlanFile(await file.text());
  } catch (err) {
    s.setNotice({
      variant: "critical",
      title: `Couldn't import ${file.name}`,
      lines: [err instanceof PlanFileError ? err.message : String(err)],
    });
    return 0;
  }
  if (plans.length === 1) {
    return (await s.loadPlan(plans[0]!, { savedId: null, source: "file", baseline: null })) ? 1 : 0;
  }
  try {
    for (const p of plans) storeDeps.storage.save(p);
  } catch (err) {
    s.setNotice({ variant: "critical", title: "Couldn't import all plans", lines: [String(err)] });
    return 0;
  }
  s.setNotice({ variant: "success", title: `Imported ${plans.length} plans into My plans`, lines: [] });
  return plans.length;
}
