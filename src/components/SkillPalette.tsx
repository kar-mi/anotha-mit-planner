import { useDraggable } from "@dnd-kit/core";
import { Heading, Stack, Text, Tooltip } from "@primer/react";
import type { Skill } from "../../shared/types.ts";
import { JOB_INFO, skillsFor } from "../../data/jobs/index.ts";
import { skillSummary } from "../lib/format.ts";
import { KEYBOARD_LEAD_SEC, usePlanStore } from "../state/planStore.ts";
import "./SkillPalette.css";
import { scoped } from "../lib/scopedClasses.ts";
import { SkillIcon } from "./SkillIcon.tsx";

const styles = scoped("sp");

export interface PaletteDragData {
  type: "skill";
  skillId: string;
  casterSlot: number;
}

export function SkillChip({ skill, overlay = false }: { skill: Skill; overlay?: boolean }) {
  return (
    <span className={`${styles.chip} ${overlay ? styles.overlay : ""}`}>
      <SkillIcon skill={skill} size={18} />
      {skill.name}
      <span className={styles.cd}>{skill.gcd ? "GCD" : `${skill.cooldownSec}s`}</span>
    </span>
  );
}

function DraggableSkill({ skill, casterSlot }: { skill: Skill; casterSlot: number }) {
  const data: PaletteDragData = { type: "skill", skillId: skill.id, casterSlot };
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `palette:${skill.id}`, data });
  return (
    <Tooltip text={skillSummary(skill)} direction="e">
      <button
        ref={setNodeRef}
        type="button"
        onClick={() => usePlanStore.getState().placeSkillAtCursor(skill.id, casterSlot)}
        className={`${styles.chip} ${isDragging ? styles.dragging : ""}`}
        {...attributes}
        {...listeners}
      >
        <SkillIcon skill={skill} size={18} />
        {skill.name}
        <span className={styles.cd}>{skill.gcd ? "GCD" : `${skill.cooldownSec}s`}</span>
      </button>
    </Tooltip>
  );
}

export function SkillPalette() {
  const slot = usePlanStore((s) => s.selectedSlot);
  const member = usePlanStore((s) => s.plan?.party.find((m) => m.slot === slot));
  const level = usePlanStore((s) => s.timeline?.level ?? 100);
  const pinned = usePlanStore((s) => s.timeline?.events.find((e) => e.id === s.pinnedEventId));
  if (!member) return null;
  const skills = skillsFor(member.job, level);
  const ogcds = skills.filter((s) => !s.gcd);
  const gcds = skills.filter((s) => s.gcd);

  return (
    <Stack gap="condensed">
      <Heading as="h2" variant="small">
        {JOB_INFO[member.job].name} skills
      </Heading>
      <Text size="small" className="fgColor-muted">
        Drag onto the timeline; targeted skills apply to the lane you drop them on. Or click a skill to place it{" "}
        {pinned ? `${KEYBOARD_LEAD_SEC}s before ${pinned.name} (pinned)` : "at 0:00 (pin a boss ability to place it there)"}.
      </Text>
      {skills.length === 0 ? (
        <Text size="small">No mitigation skills modelled for this job.</Text>
      ) : (
        <>
          <div className={styles.grid}>
            {ogcds.map((s) => (
              <DraggableSkill key={s.id} skill={s} casterSlot={slot} />
            ))}
          </div>
          {gcds.length > 0 && (
            <>
              <Text size="small" weight="semibold" className="fgColor-muted">
                GCD shields
              </Text>
              <div className={styles.grid}>
                {gcds.map((s) => (
                  <DraggableSkill key={s.id} skill={s} casterSlot={slot} />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </Stack>
  );
}
