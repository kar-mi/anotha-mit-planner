import { ActionList, ActionMenu, Heading, Stack, Text, TextInput } from "@primer/react";
import { resolveGear } from "../../shared/jobs.ts";
import { JOBS } from "../../shared/schema.ts";
import type { Job, PartyMember, Role } from "../../shared/types.ts";
import { JOB_INFO } from "../../data/jobs/index.ts";
import { ROLE_BG } from "../lib/colors.ts";
import { fmtNum } from "../lib/format.ts";
import { usePlanStore } from "../state/planStore.ts";
import "./PartyPanel.css";
import { scoped } from "../lib/scopedClasses.ts";

const styles = scoped("pp");

const ROLE_ORDER: Role[] = ["tank", "healer", "melee", "ranged", "caster"];
const ROLE_NAME: Record<Role, string> = { tank: "Tanks", healer: "Healers", melee: "Melee", ranged: "Physical ranged", caster: "Casters" };

function JobMenu({ member, onPick }: { member: PartyMember; onPick: (job: Job) => void }) {
  return (
    <ActionMenu>
      <ActionMenu.Button size="small" className={styles.jobBtn} aria-label={`Slot ${member.slot + 1} job`}>
        {member.job}
      </ActionMenu.Button>
      <ActionMenu.Overlay width="small" maxHeight="large">
        <ActionList selectionVariant="single">
          {ROLE_ORDER.map((role) => (
            <ActionList.Group key={role}>
              <ActionList.GroupHeading>{ROLE_NAME[role]}</ActionList.GroupHeading>
              {JOBS.filter((j) => JOB_INFO[j].role === role).map((job) => (
                <ActionList.Item key={job} selected={job === member.job} onSelect={() => onPick(job)}>
                  {JOB_INFO[job].name}
                </ActionList.Item>
              ))}
            </ActionList.Group>
          ))}
        </ActionList>
      </ActionMenu.Overlay>
    </ActionMenu>
  );
}

function MemberRow({ member, selected }: { member: PartyMember; selected: boolean }) {
  const { selectSlot, setJob, setMaxHp } = usePlanStore.getState();
  const defaults = usePlanStore((s) => s.timeline?.defaults);
  const info = JOB_INFO[member.job];
  const estimate = resolveGear(undefined, defaults).maxHp[info.role];

  return (
    <li
      className={`${styles.row} ${selected ? styles.selected : ""}`}
      onClick={() => selectSlot(member.slot)}
      aria-current={selected ? "true" : undefined}
    >
      <span className={styles.swatch} style={{ background: ROLE_BG[info.role] }} />
      <button
        type="button"
        className={styles.slot}
        aria-pressed={selected}
        aria-label={`Select slot ${member.slot + 1}: ${info.name}`}
        onClick={(e) => {
          e.stopPropagation();
          selectSlot(member.slot);
        }}
      >
        <span className={styles.slotNum}>{member.slot + 1}</span>
        <span className={styles.slotName}>{info.name}</span>
      </button>
      {/* Changing the job shouldn't also select the row; only the slot name does that. */}
      <span onClick={(e) => e.stopPropagation()}>
        <JobMenu member={member} onPick={(job) => setJob(member.slot, job)} />
      </span>
      <TextInput
        className={styles.hp}
        size="small"
        inputMode="numeric"
        aria-label={`Slot ${member.slot + 1} max HP`}
        placeholder={`~${fmtNum(estimate)}`}
        value={member.maxHp?.toString() ?? ""}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          const n = Number(e.target.value.replace(/[^0-9]/g, ""));
          setMaxHp(member.slot, n > 0 ? n : undefined);
        }}
      />
    </li>
  );
}

export function PartyPanel() {
  const party = usePlanStore((s) => s.plan?.party);
  const selectedSlot = usePlanStore((s) => s.selectedSlot);
  if (!party) return null;

  return (
    <Stack gap="condensed">
      <Stack direction="horizontal" justify="space-between" align="baseline">
        <Heading as="h2" variant="small">
          Party
        </Heading>
        <Text size="small" className="fgColor-muted">
          Max HP (blank = estimate)
        </Text>
      </Stack>
      <ul className={styles.list}>
        {party.map((m) => (
          <MemberRow key={m.slot} member={m} selected={m.slot === selectedSlot} />
        ))}
      </ul>
    </Stack>
  );
}
