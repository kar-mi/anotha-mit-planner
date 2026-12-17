import { useMemo, useState } from "react";
import { ActionList, ActionMenu, Button, Dialog, Flash, SegmentedControl, Stack, Text, TextInput } from "@primer/react";
import { BookIcon, PlusIcon, SearchIcon } from "@primer/octicons-react";
import { ROLES } from "../../shared/schema.ts";
import type { PartyMember, Role, Skill } from "../../shared/types.ts";
import { JOB_INFO } from "../../data/jobs/index.ts";
import { KEYBOARD_LEAD_SEC, usePlanStore } from "../state/planStore.ts";
import { abbrev, effectSummary } from "../lib/format.ts";
import { type CatalogEntry, searchCatalog } from "../lib/skillSearch.ts";
import { gameTooltip } from "../lib/skillTooltips.ts";
import { scoped } from "../lib/scopedClasses.ts";
import { SkillIcon } from "./SkillIcon.tsx";
import "./SkillCatalog.css";

const styles = scoped("sc");

const ROLE_LABELS: Record<Role | "all", string> = {
  all: "All", tank: "Tanks", healer: "Healers", melee: "Melee", ranged: "Ranged", caster: "Casters",
};
const FILTERS = ["all", ...ROLES] as const;

function Icon({ skill, size }: { skill: Skill; size: number }) {
  return skill.icon ? <SkillIcon skill={skill} size={size} /> : <span className={styles.fallback}>{abbrev(skill.name)}</span>;
}

const jobsLabel = (e: CatalogEntry) => (e.role ? `${ROLE_LABELS[e.role]} role action` : e.jobs.join(", "));

function recastLine(skill: Skill): string {
  const recast = skill.gcd ? `GCD (${skill.cooldownSec}s)` : `${skill.cooldownSec}s recast`;
  return [recast, skill.charges ? `${skill.charges} charges` : "", `Lv ${skill.minLevel}`].filter(Boolean).join(" · ");
}

/** Party members whose job can use this catalog entry. */
function membersFor(entry: CatalogEntry, party: readonly PartyMember[]): PartyMember[] {
  return party.filter((m) => entry.jobs.includes(m.job));
}

function place(skillId: string, slot: number) {
  const s = usePlanStore.getState();
  s.selectSlot(slot);
  s.placeSkillAtCursor(skillId, slot);
}

/** Add the skill for a party member who has it, or offer to swap a slot to a job that does. */
function AddToPlan({ entry, onDone }: { entry: CatalogEntry; onDone: () => void }) {
  const party = usePlanStore((s) => s.plan?.party);
  const level = usePlanStore((s) => s.timeline?.level ?? 100);
  const pinned = usePlanStore((s) => s.timeline?.events.find((e) => e.id === s.pinnedEventId));
  if (!party) return null;
  const { skill } = entry;

  if (skill.minLevel > level) {
    return (
      <Flash variant="warning" className={styles.add}>
        Not available in this fight: it needs level {skill.minLevel}, and the fight is synced to level {level}.
      </Flash>
    );
  }

  const members = membersFor(entry, party);
  const where = pinned ? `${KEYBOARD_LEAD_SEC}s before ${pinned.name} (pinned)` : "at 0:00 (pin a boss ability to place it there)";

  if (members.length > 0) {
    return (
      <div className={styles.add}>
        <Text as="div" size="small" weight="semibold">
          Add to plan
        </Text>
        <Text as="div" size="small" className="fgColor-muted">
          Places it {where}.
        </Text>
        <Stack direction="horizontal" gap="condensed" wrap="wrap">
          {members.map((m) => (
            <Button
              key={m.slot}
              size="small"
              leadingVisual={PlusIcon}
              onClick={() => {
                place(skill.id, m.slot);
                onDone();
              }}
            >
              Add for {m.slot + 1}. {m.job}
            </Button>
          ))}
        </Stack>
      </div>
    );
  }

  const jobNames = entry.role ? `${ROLE_LABELS[entry.role].replace(/s$/, "").toLowerCase()} (${entry.jobs.join(", ")})` : JOB_INFO[entry.jobs[0]!].name;
  return (
    <div className={styles.add}>
      <Flash variant="warning">
        <Text size="small">
          No {jobNames} in your party. Swap a slot to {entry.role ? "one of those jobs" : entry.jobs[0]} to use this skill.
        </Text>
      </Flash>
      <Stack direction="horizontal" gap="condensed" wrap="wrap">
        {entry.jobs.map((job) => (
          <ActionMenu key={job}>
            <ActionMenu.Button size="small">Swap a slot to {job}</ActionMenu.Button>
            <ActionMenu.Overlay width="small">
              <ActionList>
                <ActionList.GroupHeading>Replace which slot?</ActionList.GroupHeading>
                {party.map((m) => (
                  <ActionList.Item
                    key={m.slot}
                    onSelect={() => {
                      usePlanStore.getState().setJob(m.slot, job);
                      place(skill.id, m.slot);
                      onDone();
                    }}
                  >
                    {m.slot + 1}. {JOB_INFO[m.job].name}
                  </ActionList.Item>
                ))}
              </ActionList>
            </ActionMenu.Overlay>
          </ActionMenu>
        ))}
      </Stack>
    </div>
  );
}

function SkillDetails({ entry, onDone }: { entry: CatalogEntry; onDone: () => void }) {
  const { skill } = entry;
  const tooltip = gameTooltip(skill);
  return (
    <div className={styles.details}>
      <div className={styles.title}>
        <Icon skill={skill} size={40} />
        <div>
          <Text as="div" weight="semibold">
            {skill.name}
          </Text>
          <Text as="div" size="small" className="fgColor-muted">
            {jobsLabel(entry)} · {recastLine(skill)}
          </Text>
          {entry.role && (
            <Text as="div" size="small" className="fgColor-muted">
              {entry.jobs.join(", ")}
            </Text>
          )}
        </div>
      </div>
      {tooltip && (
        <Text as="p" size="small" className={styles.tooltip}>
          {tooltip}
        </Text>
      )}
      <Text as="div" size="small" weight="semibold">
        Modelled as
      </Text>
      <ul className={styles.effects}>
        {skill.effects.map((e, i) => (
          <li key={i}>
            <Text size="small">{effectSummary(e)}</Text>
          </li>
        ))}
      </ul>
      {skill.note && (
        <Text as="p" size="small" className={`${styles.note} fgColor-muted`}>
          {skill.note}
        </Text>
      )}
      <AddToPlan entry={entry} onDone={onDone} />
    </div>
  );
}

function SkillCatalogDialog({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<Role | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const results = useMemo(() => searchCatalog(query, role), [query, role]);
  const selected = results.find((e) => e.skill.id === selectedId) ?? results[0];
  const partyJobs = usePlanStore((s) => s.plan?.party.map((m) => m.job).join(",") ?? "");
  const inParty = (e: CatalogEntry) => e.jobs.some((j) => partyJobs.split(",").includes(j));

  return (
    <Dialog title="Skills catalog" onClose={onClose} width="xlarge" height="large">
      <Stack gap="condensed" className={styles.body}>
        <TextInput
          leadingVisual={SearchIcon}
          aria-label="Search skills"
          placeholder="Search by name, job or effect (e.g. “party shield”, “SCH”, “magic”)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          block
          autoFocus
        />
        <SegmentedControl aria-label="Filter by role" size="small">
          {FILTERS.map((r) => (
            <SegmentedControl.Button key={r} selected={role === r} onClick={() => setRole(r)}>
              {ROLE_LABELS[r]}
            </SegmentedControl.Button>
          ))}
        </SegmentedControl>
        <Text size="small" className="fgColor-muted" aria-live="polite">
          {results.length} {results.length === 1 ? "skill" : "skills"}
        </Text>
        <div className={styles.columns}>
          <ul className={styles.list} aria-label="Skills">
            {results.map((e) => (
              <li key={e.skill.id}>
                <button
                  type="button"
                  aria-pressed={e === selected}
                  className={`${styles.row} ${e === selected ? styles.selected : ""}`}
                  onClick={() => setSelectedId(e.skill.id)}
                >
                  <Icon skill={e.skill} size={24} />
                  <span className={styles.name}>
                    {e.skill.name}
                    {partyJobs && !inParty(e) && <span className={styles.missing}> · not in party</span>}
                  </span>
                  <span className={styles.jobs}>{e.role ? ROLE_LABELS[e.role] : e.jobs.join(", ")}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className={styles.pane}>
            {selected ? (
              <SkillDetails entry={selected} onDone={onClose} />
            ) : (
              <Text size="small" className="fgColor-muted">
                No skills match.
              </Text>
            )}
          </div>
        </div>
      </Stack>
    </Dialog>
  );
}

/** Opens a searchable catalog of every modelled mitigation skill, across all jobs. */
export function SkillCatalogButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button leadingVisual={BookIcon} block onClick={() => setOpen(true)}>
        Skills catalog
      </Button>
      {open && <SkillCatalogDialog onClose={() => setOpen(false)} />}
    </>
  );
}
