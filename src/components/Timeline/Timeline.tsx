import { type CSSProperties, useEffect, useMemo, useRef } from "react";
import { Tooltip } from "@primer/react";
import { FlagIcon } from "@primer/octicons-react";
import { validatePlan } from "../../../shared/cooldowns.ts";
import type { HitResult } from "../../../shared/mitigation.ts";
import type { EventKind } from "../../../shared/types.ts";
import { CATALOG } from "../../../data/jobs/index.ts";
import { KIND_FG } from "../../lib/colors.ts";
import { damageEventNumbers, layoutMarkers, MARKER_SIZE } from "../../lib/eventMarkers.ts";
import { fmtTime } from "../../lib/format.ts";
import { usePlanStore } from "../../state/planStore.ts";
import { Lane } from "./Lane.tsx";
import { EVENT_LANE_H, gridStep, LABEL_W, phaseSpans, tickStep, timeToX, xToTime } from "./layout.ts";
import "./Timeline.css";
import { scoped } from "../../lib/scopedClasses.ts";

const styles = scoped("tl");

/** Marker shape per event kind, so kinds stay distinguishable without reading the name. */
const MARKER_SHAPE: Record<EventKind, string> = {
  raidwide: styles.shapeCircle!,
  tankbuster: styles.shapeSquare!,
  "shared-tb": styles.shapeSquare!,
  stack: styles.shapeDiamond!,
  spread: styles.shapeDiamond!,
  dot: styles.shapeDashed!,
  enrage: styles.shapeFilled!,
  info: styles.shapeCircle!,
};

/** Rough widths, used to hide tick labels that a phase label would cover. */
const TICK_LABEL_W = 36;
const END_ICON_SIZE = 16;
const phaseLabelW = (name: string) => name.length * 7 + 12;

/** Repeating 1px lines every `minor` and `major` seconds, aligned so a line falls on t = 0. */
function gridBackground(prepullSec: number, pxPerSec: number, minor: number, major: number): CSSProperties {
  const layer = (step: number, color: string) => ({
    image: `repeating-linear-gradient(to right, ${color} 0 1px, transparent 1px ${step * pxPerSec}px)`,
    pos: `${(((prepullSec % step) + step) % step) * pxPerSec}px 0`,
  });
  const layers = [layer(major, "var(--borderColor-default)")];
  if (minor < major) layers.push(layer(minor, "var(--borderColor-muted)"));
  return {
    backgroundImage: layers.map((l) => l.image).join(", "),
    backgroundPosition: layers.map((l) => l.pos).join(", "),
  };
}

export function Timeline({ results }: { results: Map<string, HitResult> }) {
  const timeline = usePlanStore((s) => s.timeline);
  const plan = usePlanStore((s) => s.plan);
  const pxPerSec = usePlanStore((s) => s.pxPerSec);
  const selectedSlot = usePlanStore((s) => s.selectedSlot);
  const selectedPlacementId = usePlanStore((s) => s.selectedPlacementId);
  const activeEventId = usePlanStore((s) => s.hoveredEventId ?? s.pinnedEventId);
  const pinnedEventId = usePlanStore((s) => s.pinnedEventId);
  const { hoverEvent, pinEvent, setZoom, selectPlacement } = usePlanStore.getState();
  const scroller = useRef<HTMLDivElement>(null);

  const violations = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!plan || !timeline) return map;
    for (const v of validatePlan({ plan, timeline, catalog: CATALOG })) {
      map.set(v.placementId, [...(map.get(v.placementId) ?? []), v.message]);
    }
    return map;
  }, [plan, timeline]);

  // Ctrl/Cmd + wheel zooms around the pointer (non-passive listener so we can preventDefault).
  useEffect(() => {
    const el = scroller.current;
    if (!el || !plan) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const { pxPerSec: px } = usePlanStore.getState();
      const pointerX = e.clientX - el.getBoundingClientRect().left - LABEL_W;
      const t = xToTime(el.scrollLeft + pointerX, plan.settings.prepullSec, px);
      setZoom(px * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
      const next = usePlanStore.getState().pxPerSec;
      el.scrollLeft = timeToX(t, plan.settings.prepullSec, next) - pointerX;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [plan, setZoom]);

  const prepullSec = plan?.settings.prepullSec ?? 0;
  // Only damaging events go on the timeline; the damage table still lists the rest.
  const markers = useMemo(() => {
    const numbers = damageEventNumbers(results);
    const items = (timeline?.events ?? [])
      .filter((ev) => numbers.has(ev.id))
      .map((ev) => ({ event: ev, n: numbers.get(ev.id)!, x: timeToX(ev.tSec, prepullSec, pxPerSec) }));
    return layoutMarkers(items);
  }, [results, timeline, prepullSec, pxPerSec]);

  if (!timeline || !plan) return null;
  const trackWidth = timeToX(timeline.durationSec, prepullSec, pxPerSec) + 40;
  const step = tickStep(pxPerSec);
  const minor = gridStep(pxPerSec);
  const ticks: number[] = [];
  for (let t = Math.ceil(-prepullSec / step) * step; t <= timeline.durationSec; t += step) ticks.push(t);
  const phases = phaseSpans(timeline.phases, timeline.durationSec).map((p) => {
    const x = timeToX(p.startSec, prepullSec, pxPerSec);
    return { ...p, x, width: Math.min(phaseLabelW(p.name), timeToX(p.endSec, prepullSec, pxPerSec) - x) };
  });
  const endX = timeToX(timeline.durationSec, prepullSec, pxPerSec);
  const endLabel = `Fight ends at ${fmtTime(timeline.durationSec, 0)}`;
  const tickCovered = (x: number) =>
    phases.some((p) => x < p.x + p.width && x + TICK_LABEL_W > p.x) || x + TICK_LABEL_W > endX - END_ICON_SIZE / 2;
  const gridLines = gridBackground(prepullSec, pxPerSec, minor, step);

  return (
    <div ref={scroller} className={styles.scroller} onClick={() => selectPlacement(null)}>
      <div className={styles.grid} style={{ width: LABEL_W + trackWidth }}>
        {/* grid lines behind every lane: minor lines at the snap step, major lines at the ruler ticks */}
        <div className={styles.gridLines} style={{ left: LABEL_W, width: trackWidth, ...gridLines }} />

        {/* ruler */}
        <div className={`${styles.row} ${styles.rulerRow}`} style={{ height: 22 }}>
          <div className={styles.label} style={{ width: LABEL_W }}>
            Time
          </div>
          <div className={styles.track} style={{ width: trackWidth }}>
            {ticks.map((t) => {
              const x = timeToX(t, prepullSec, pxPerSec);
              return (
                <span key={t} className={`${styles.tick} ${t === 0 ? styles.tickZero : ""}`} style={{ left: x }}>
                  {tickCovered(x) ? null : fmtTime(t, 0)}
                </span>
              );
            })}
            {phases.map((p) => (
              <span key={p.startSec} className={styles.phase} style={{ left: p.x, width: p.width }} title={`${p.name} starts at ${fmtTime(p.startSec)}`}>
                {p.name}
              </span>
            ))}
            <span className={styles.endIcon} style={{ left: endX }} title={endLabel}>
              <FlagIcon size={END_ICON_SIZE} aria-label={endLabel} />
            </span>
          </div>
        </div>

        {/* boss events */}
        <div className={styles.row} style={{ height: EVENT_LANE_H }}>
          <div className={styles.label} style={{ width: LABEL_W }}>
            {timeline.boss}
          </div>
          <div className={styles.track} style={{ width: trackWidth }}>
            {markers.map(({ event: ev, n, x, row, showName }) => {
              const dies = results.get(ev.id)?.targets.some((t) => !t.survives) ?? false;
              const desc = `#${n} · ${fmtTime(ev.tSec)} · ${ev.name} — ${[ev.kind, ev.damageType].filter(Boolean).join(", ")}${dies ? " · lethal" : ""}`;
              return (
                <Tooltip key={ev.id} text={desc} direction="s">
                  <button
                    type="button"
                    className={[styles.event, dies && styles.eventDies, ev.placeholder && styles.eventPlaceholder, ev.id === activeEventId && styles.eventActive]
                      .filter(Boolean)
                      .join(" ")}
                    style={{ left: x, top: 2 + row * MARKER_SIZE, color: KIND_FG[ev.kind] }}
                    aria-pressed={ev.id === pinnedEventId}
                    aria-label={desc}
                    onMouseEnter={() => hoverEvent(ev.id)}
                    onMouseLeave={() => hoverEvent(null)}
                    onFocus={() => hoverEvent(ev.id)}
                    onBlur={() => hoverEvent(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      pinEvent(ev.id);
                    }}
                  >
                    <span className={`${styles.marker} ${MARKER_SHAPE[ev.kind]}`} style={{ width: MARKER_SIZE, height: MARKER_SIZE }}>
                      <span className={styles.markerNum}>{n}</span>
                    </span>
                    {showName && <span className={styles.eventName}>{ev.name}</span>}
                  </button>
                </Tooltip>
              );
            })}
          </div>
        </div>

        {/* party lanes */}
        {plan.party.map((m) => (
          <Lane
            key={m.slot}
            member={m}
            plan={plan}
            trackWidth={trackWidth}
            endSec={timeline.durationSec}
            pxPerSec={pxPerSec}
            selected={m.slot === selectedSlot}
            violations={violations}
            selectedPlacementId={selectedPlacementId}
          />
        ))}

        {/* guides: one per damaging event, plus the active one if it was picked from the table */}
        <div className={styles.guides} style={{ left: LABEL_W, width: trackWidth }}>
          <span className={styles.fightEnd} style={{ left: endX }} />
          {phases.map((p) => (
            <span key={`phase-${p.startSec}`} className={styles.phaseLine} style={{ left: p.x }} />
          ))}
          {timeline.events
            .filter((ev) => results.get(ev.id)?.hasDamage || ev.id === activeEventId)
            .map((ev) => {
              const dies = results.get(ev.id)?.targets.some((t) => !t.survives);
              return (
                <span
                  key={ev.id}
                  className={[styles.guide, dies && styles.guideDies, ev.id === activeEventId && styles.guideActive].filter(Boolean).join(" ")}
                  style={{ left: timeToX(ev.tSec, prepullSec, pxPerSec) }}
                />
              );
            })}
        </div>
      </div>
    </div>
  );
}
