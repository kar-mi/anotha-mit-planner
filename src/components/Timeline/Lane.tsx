import { useMemo } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { unavailableWindows } from "../../../shared/cooldowns.ts";
import { JOB_ROLE } from "../../../shared/jobs.ts";
import type { PartyMember, Placement, Plan } from "../../../shared/types.ts";
import { CATALOG, JOB_INFO } from "../../../data/jobs/index.ts";
import { ROLE_BG } from "../../lib/colors.ts";
import { abbrev, fmtTime, longestEffect, skillSummary } from "../../lib/format.ts";
import { usePlanStore } from "../../state/planStore.ts";
import { clippedWidth, LANE_PAD, LABEL_W, ROW_H, timeToX } from "./layout.ts";
import { scoped } from "../../lib/scopedClasses.ts";
import { SkillIcon } from "../SkillIcon.tsx";

const styles = scoped("tl");

export interface LaneDropData {
  slot: number;
}
export interface PlacementDragData {
  type: "placement";
  placementId: string;
}

interface BarProps {
  placement: Placement;
  row: number;
  plan: Plan;
  /** End of the fight; bars are cut off here. */
  endSec: number;
  pxPerSec: number;
  invalid: string[];
  selected: boolean;
}

function PlacementBar({ placement, row, plan, endSec, pxPerSec, invalid, selected }: BarProps) {
  const skill = CATALOG.byId.get(placement.skillId);
  const data: PlacementDragData = { type: "placement", placementId: placement.id };
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: `placement:${placement.id}`, data });
  const { selectPlacement, removePlacement } = usePlanStore.getState();
  if (!skill) return null;

  const left = timeToX(placement.tSec, plan.settings.prepullSec, pxPerSec);
  const width = Math.max(6, clippedWidth(placement.tSec, placement.tSec + longestEffect(skill), endSec, pxPerSec));
  const caster = plan.party.find((m) => m.slot === placement.slot);
  const target = placement.targetSlot !== undefined && placement.targetSlot !== placement.slot ? placement.targetSlot : undefined;
  const iconSize = ROW_H - 10;
  const showIcon = Boolean(skill.icon) && width >= iconSize + 8;
  const textRoom = width - (showIcon ? iconSize + 2 : 0);
  // Narrow bars: the icon alone identifies the skill; without one, fall back to initials.
  const label = textRoom > skill.name.length * 6.5 + 16 ? skill.name : showIcon && textRoom <= 24 ? "" : abbrev(skill.name);
  const title = [
    `${fmtTime(placement.tSec)} ${skillSummary(skill)}`,
    target !== undefined ? `Target: slot ${target + 1}` : "",
    ...invalid,
    "Drag or ←/→ to move · ↑/↓ to retarget · double-click or Delete to remove",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <div
      ref={setNodeRef}
      aria-label={`${skill.name} at ${fmtTime(placement.tSec)}`}
      title={title}
      className={[styles.bar, selected && styles.barSelected, invalid.length > 0 && styles.barInvalid, isDragging && styles.barDragging]
        .filter(Boolean)
        .join(" ")}
      style={{
        left,
        width,
        top: LANE_PAD + row * ROW_H,
        height: ROW_H - 8,
        background: caster ? ROLE_BG[JOB_ROLE[caster.job]] : undefined,
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
      }}
      onClick={(e) => {
        e.stopPropagation();
        selectPlacement(placement.id);
      }}
      onDoubleClick={() => removePlacement(placement.id)}
      onFocus={() => selectPlacement(placement.id)}
      {...attributes}
      {...listeners}
    >
      {showIcon && <SkillIcon skill={skill} size={iconSize} />}
      {label}
      {target !== undefined && <span>→{target + 1}</span>}
    </div>
  );
}

interface LaneProps {
  member: PartyMember;
  plan: Plan;
  trackWidth: number;
  /** End of the fight; bars and recasts are cut off here. */
  endSec: number;
  pxPerSec: number;
  selected: boolean;
  violations: Map<string, string[]>;
  selectedPlacementId: string | null;
}

export function Lane({ member, plan, trackWidth, endSec, pxPerSec, selected, violations, selectedPlacementId }: LaneProps) {
  const drop: LaneDropData = { slot: member.slot };
  const { setNodeRef, isOver } = useDroppable({ id: `lane:${member.slot}`, data: drop });
  const selectSlot = usePlanStore((s) => s.selectSlot);

  // One sub-row per distinct skill (ordered by first use), so a skill's bars and recast share a row.
  const { rows, placements } = useMemo(() => {
    const mine = plan.placements.filter((p) => p.slot === member.slot).sort((a, b) => a.tSec - b.tSec);
    const rows = new Map<string, number>();
    for (const p of mine) if (!rows.has(p.skillId)) rows.set(p.skillId, rows.size);
    return { rows, placements: mine };
  }, [plan.placements, member.slot]);

  const height = Math.max(1, rows.size) * ROW_H + LANE_PAD * 2;
  const { prepullSec } = plan.settings;

  return (
    <div className={styles.row} style={{ height }}>
      <div
        className={`${styles.label} ${selected ? styles.labelSelected : ""}`}
        style={{ width: LABEL_W }}
        onClick={() => selectSlot(member.slot)}
        title={`Slot ${member.slot + 1}: ${JOB_INFO[member.job].name}. Click to show its skills.`}
      >
        <span className={styles.labelSwatch} style={{ background: ROLE_BG[JOB_ROLE[member.job]] }} />
        {member.slot + 1}. {member.job}
      </div>
      <div ref={setNodeRef} className={`${styles.track} ${isOver ? styles.dropActive : ""}`} style={{ width: trackWidth }}>
        {[...rows].map(([skillId, row]) =>
          unavailableWindows(plan, CATALOG, member.slot, skillId).map(([from, to]) => (
            <div
              key={`${skillId}-${from}`}
              className={styles.recast}
              style={{
                left: timeToX(from, prepullSec, pxPerSec),
                width: clippedWidth(from, to, endSec, pxPerSec),
                top: LANE_PAD + row * ROW_H + ROW_H - 8,
              }}
            />
          )),
        )}
        {placements.map((p) => (
          <PlacementBar
            key={p.id}
            placement={p}
            row={rows.get(p.skillId) ?? 0}
            plan={plan}
            endSec={endSec}
            pxPerSec={pxPerSec}
            invalid={violations.get(p.id) ?? []}
            selected={p.id === selectedPlacementId}
          />
        ))}
      </div>
    </div>
  );
}
