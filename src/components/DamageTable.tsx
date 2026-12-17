import { useState } from "react";
import { Button, Checkbox, Label, Stack, Text } from "@primer/react";
import { InlineField } from "./Field.tsx";
import { DownloadIcon } from "@primer/octicons-react";
import type { HitResult } from "../../shared/mitigation.ts";
import { KIND_LABEL_VARIANT } from "../lib/colors.ts";
import { csvFilename, resultsToCsv } from "../lib/csv.ts";
import { downloadText } from "../lib/download.ts";
import { damageEventNumbers } from "../lib/eventMarkers.ts";
import { fmtNum, fmtPct, fmtTime } from "../lib/format.ts";
import { usePlanStore } from "../state/planStore.ts";
import "./DamageTable.css";
import { scoped } from "../lib/scopedClasses.ts";

const styles = scoped("dt");

export function DamageTable({ results }: { results: Map<string, HitResult> }) {
  const plan = usePlanStore((s) => s.plan);
  const timeline = usePlanStore((s) => s.timeline);
  const activeEventId = usePlanStore((s) => s.hoveredEventId ?? s.pinnedEventId);
  const { hoverEvent, pinEvent } = usePlanStore.getState();
  const [showAll, setShowAll] = useState(false);
  if (!plan || !timeline) return null;

  const numbers = damageEventNumbers(results);
  const job = (slot: number) => plan.party.find((m) => m.slot === slot)?.job ?? "?";
  const rows = [...results.values()].filter((r) => showAll || r.hasDamage);
  const lethal = rows.filter((r) => r.targets.some((t) => !t.survives)).length;

  return (
    <Stack gap="condensed">
      <Stack direction="horizontal" justify="space-between" align="center" wrap="wrap">
        <Text size="small" className="fgColor-muted">
          {rows.length} events{lethal > 0 ? ` · ${lethal} lethal` : ""}. Each row shows the worst-hit target; # matches the markers on the timeline. Click a row to pin it.
        </Text>
        <Stack direction="horizontal" align="center" gap="normal">
          <InlineField label="Show non-damage events">
            <Checkbox checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
          </InlineField>
          <Button
            size="small"
            leadingVisual={DownloadIcon}
            onClick={() => downloadText(csvFilename(timeline), resultsToCsv([...results.values()], plan), "text/csv;charset=utf-8")}
          >
            Download CSV
          </Button>
        </Stack>
      </Stack>
      <div className={styles.wrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th title="Matches the numbered markers on the timeline">#</th>
              <th>Time</th>
              <th className={styles.left}>Ability</th>
              <th className={styles.left}>Kind</th>
              <th>Unmitigated</th>
              <th>Mit</th>
              <th>Shield</th>
              <th className={styles.left}>Worst target</th>
              <th>Taken</th>
              <th>HP left</th>
              <th>Deaths</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const ev = r.event;
              const w = r.worst;
              const deaths = r.targets.filter((t) => !t.survives).length;
              const cls = [styles.row, deaths > 0 && styles.lethal, ev.id === activeEventId && styles.active].filter(Boolean).join(" ");
              return (
                <tr
                  key={ev.id}
                  className={cls}
                  onMouseEnter={() => hoverEvent(ev.id)}
                  onMouseLeave={() => hoverEvent(null)}
                  onClick={() => pinEvent(ev.id)}
                >
                  <td className={styles.muted}>{numbers.get(ev.id) ?? "–"}</td>
                  <td>{fmtTime(ev.tSec)}</td>
                  <td className={styles.left}>
                    {ev.name}
                    {ev.placeholder && <span className={styles.muted}> (placeholder)</span>}
                  </td>
                  <td className={styles.left}>
                    <Label variant={KIND_LABEL_VARIANT[ev.kind]} size="small">
                      {ev.kind}
                    </Label>{" "}
                    <span className={styles.muted}>{ev.damageType ?? ""}</span>
                  </td>
                  {w ? (
                    <>
                      <td>{fmtNum(w.unmitigated)}</td>
                      <td>{w.invuln ? "invuln" : fmtPct(w.mitPct, 1)}</td>
                      <td>{w.shieldAbsorbed ? fmtNum(w.shieldAbsorbed) : "–"}</td>
                      <td className={styles.left}>
                        {w.slot + 1}. {job(w.slot)}
                        {r.targets.length > 1 && <span className={styles.muted}> of {r.targets.length}</span>}
                      </td>
                      <td>{fmtNum(w.taken)}</td>
                      <td>{w.survives ? fmtPct(w.hpRemainingPct) : "dead"}</td>
                      <td>{deaths || "–"}</td>
                    </>
                  ) : (
                    <td colSpan={7} className={`${styles.left} ${styles.muted}`}>
                      No damage data
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Stack>
  );
}
