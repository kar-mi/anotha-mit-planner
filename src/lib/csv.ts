import type { HitResult } from "../../shared/mitigation.ts";
import type { Plan, Timeline } from "../../shared/types.ts";

const CSV_COLUMNS = [
  "time_sec", "ability", "kind", "damage_type", "placeholder", "slot", "job",
  "unmitigated", "mit_pct", "mitigations", "after_mit", "shield_absorbed", "shields",
  "invuln", "taken", "max_hp", "hp_left_pct", "survives",
] as const;

/** RFC 4180 field: quote when needed, double inner quotes. */
export function csvField(v: string | number | boolean): string {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One row per damaging event per targeted party member. */
export function resultsToCsv(results: readonly HitResult[], plan: Plan): string {
  const job = (slot: number) => plan.party.find((m) => m.slot === slot)?.job ?? "";
  const lines = [CSV_COLUMNS.join(",")];
  for (const r of results) {
    if (!r.hasDamage) continue;
    const ev = r.event;
    for (const t of r.targets) {
      const row: (string | number | boolean)[] = [
        ev.tSec, ev.name, ev.kind, ev.damageType ?? "", ev.placeholder ?? false, t.slot + 1, job(t.slot),
        t.unmitigated, (t.mitPct * 100).toFixed(2), t.mitigations.map((m) => `${m.skillName} ${Math.round(m.pct * 100)}%`).join("; "),
        t.afterMit, t.shieldAbsorbed, t.shields.map((s) => `${s.skillName} ${s.absorbed}/${s.available}`).join("; "),
        t.invuln, t.taken, t.effectiveMaxHp, (t.hpRemainingPct * 100).toFixed(1), t.survives,
      ];
      lines.push(row.map(csvField).join(","));
    }
  }
  return `${lines.join("\r\n")}\r\n`;
}

export function csvFilename(timeline: Pick<Timeline, "id">): string {
  return `${timeline.id}-mitigation.csv`;
}

/** Browser download of a text file. */
export function downloadText(filename: string, text: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
