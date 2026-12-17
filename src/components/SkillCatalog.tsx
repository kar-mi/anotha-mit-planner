import { useMemo, useState } from "react";
import { Button, Dialog, SegmentedControl, Stack, Text, TextInput } from "@primer/react";
import { BookIcon, SearchIcon } from "@primer/octicons-react";
import { ROLES } from "../../shared/schema.ts";
import type { Role, Skill } from "../../shared/types.ts";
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

function SkillDetails({ entry }: { entry: CatalogEntry }) {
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
    </div>
  );
}

function SkillCatalogDialog({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<Role | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const results = useMemo(() => searchCatalog(query, role), [query, role]);
  const selected = results.find((e) => e.skill.id === selectedId) ?? results[0];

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
                  <span className={styles.name}>{e.skill.name}</span>
                  <span className={styles.jobs}>{e.role ? ROLE_LABELS[e.role] : e.jobs.join(", ")}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className={styles.pane}>
            {selected ? (
              <SkillDetails entry={selected} />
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
