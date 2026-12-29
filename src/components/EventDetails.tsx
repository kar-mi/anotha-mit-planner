import { Heading, Label, Stack, Text } from "@primer/react";
import type { HitResult } from "../../shared/mitigation.ts";
import { KIND_LABEL_VARIANT } from "../lib/colors.ts";
import { fmtNum, fmtPct, fmtTime } from "../lib/format.ts";
import { usePlanStore } from "../state/planStore.ts";
import "./EventDetails.css";
import { scoped } from "../lib/scopedClasses.ts";

const styles = scoped("ed");

export function EventDetails({ results }: { results: Map<string, HitResult> }) {
  const plan = usePlanStore((s) => s.plan);
  const eventId = usePlanStore((s) => s.hoveredEventId ?? s.pinnedEventId);
  const pinned = usePlanStore((s) => s.pinnedEventId !== null && s.pinnedEventId === eventId);
  const result = eventId ? results.get(eventId) : undefined;

  if (!plan || !result) {
    return (
      <div className={styles.panel}>
        <Text className="fgColor-muted">Hover over or tap a boss ability for its damage breakdown. Click or tap one to pin it.</Text>
      </div>
    );
  }

  const { event: ev } = result;
  const job = (slot: number) => plan.party.find((m) => m.slot === slot)?.job ?? "?";

  return (
    <div className={styles.panel}>
      <Stack gap="condensed">
        <Stack direction="horizontal" align="center" gap="condensed" wrap="wrap">
          <Heading as="h2" variant="small">
            {fmtTime(ev.tSec)} {ev.name}
          </Heading>
          <Label variant={KIND_LABEL_VARIANT[ev.kind]}>{ev.kind}</Label>
          {ev.damageType && <Label>{ev.damageType}</Label>}
          {ev.ignoresMitigation && <Label variant="attention">ignores mitigation</Label>}
          {ev.hits && ev.hits > 1 && <Label>{ev.hits} hits</Label>}
          {ev.placeholder && <Label variant="attention">placeholder damage</Label>}
          {pinned && <Label variant="secondary">pinned</Label>}
        </Stack>
        {ev.note && <Text size="small" className="fgColor-muted">{ev.note}</Text>}

        {!result.hasDamage ? (
          <Text size="small" className="fgColor-muted">
            No damage data for this event.
          </Text>
        ) : (
          <div className={styles.wrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Target</th>
                  <th>Unmitigated</th>
                  <th>Mit</th>
                  <th className={styles.left}>From</th>
                  <th>Shield</th>
                  <th>Taken</th>
                  <th className={styles.left}>HP left</th>
                </tr>
              </thead>
              <tbody>
                {result.targets.map((t) => {
                  const fill = t.hpRemainingPct;
                  const hpClass = !t.survives ? styles.hpDead : fill < 0.25 ? styles.hpLow : "";
                  return (
                    <tr key={t.slot} className={t.survives ? undefined : styles.dead}>
                      <td>
                        {t.slot + 1}. {job(t.slot)}
                      </td>
                      <td>{fmtNum(t.unmitigated)}</td>
                      <td>{t.invuln ? "invuln" : fmtPct(t.mitPct, 1)}</td>
                      <td className={`${styles.left} ${styles.sources}`}>
                        {t.mitigations.map((m) => `${m.skillName} ${fmtPct(m.pct)}`).join(", ") || "none"}
                        {t.suppressed.length > 0 && (
                          <span className={styles.suppressed}>
                            {" "}
                            (doesn't stack: {t.suppressed.map((m) => `${m.skillName} under ${m.byName}`).join(", ")})
                          </span>
                        )}
                      </td>
                      <td title={t.shields.map((s) => `${s.skillName}: ${fmtNum(s.absorbed)} of ${fmtNum(s.available)}`).join("\n")}>
                        {t.shieldAbsorbed ? fmtNum(t.shieldAbsorbed) : "–"}
                      </td>
                      <td>{fmtNum(t.taken)}</td>
                      <td className={styles.left}>
                        <span className={styles.hpBar}>
                          <span className={`${styles.hpFill} ${hpClass}`} style={{ width: `${fill * 100}%` }} />
                        </span>
                        {t.survives ? fmtPct(fill) : "dead"}
                        <span className={styles.sources}> / {fmtNum(t.effectiveMaxHp)}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Stack>
    </div>
  );
}
