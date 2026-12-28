import { Button, IconButton } from "@primer/react";
import { ArrowDownIcon, ArrowUpIcon, TrashIcon } from "@primer/octicons-react";
import { CATALOG } from "../../data/jobs/index.ts";
import { fmtTime, isTargeted } from "../lib/format.ts";
import { scoped } from "../lib/scopedClasses.ts";
import { COARSE_QUERY, useMediaQuery, useNarrow } from "../lib/useNarrow.ts";
import { usePlanStore } from "../state/planStore.ts";
import "./SelectionBar.css";

const styles = scoped("sb");

/** Move, retarget and remove the selected skill without a keyboard. Only shown on narrow or touch screens. */
export function SelectionBar() {
  const narrow = useNarrow();
  const coarse = useMediaQuery(COARSE_QUERY);
  const plan = usePlanStore((s) => s.plan);
  const selectedId = usePlanStore((s) => s.selectedPlacementId);
  const { nudgeSelected, retargetSelected, removePlacement } = usePlanStore.getState();

  const placement = plan?.placements.find((p) => p.id === selectedId);
  const skill = placement && CATALOG.byId.get(placement.skillId);
  if ((!narrow && !coarse) || !plan || !placement || !skill) return null;

  const targeted = isTargeted(skill);
  const target = plan.party.find((m) => m.slot === (placement.targetSlot ?? placement.slot));

  return (
    <div className={styles.bar} role="group" aria-label="Selected skill">
      <span className={`${styles.name} ${targeted ? styles.targeted : ""}`}>
        <strong>{skill.name}</strong> {fmtTime(placement.tSec)}
        {targeted && target && ` → ${target.slot + 1}. ${target.job}`}
      </span>
      <Button aria-label="Move 1 second earlier" onClick={() => nudgeSelected(-1)}>
        −1s
      </Button>
      <Button aria-label="Move 1 second later" onClick={() => nudgeSelected(1)}>
        +1s
      </Button>
      {targeted && (
        <>
          <IconButton icon={ArrowUpIcon} aria-label="Previous target" onClick={() => retargetSelected(-1)} />
          <IconButton icon={ArrowDownIcon} aria-label="Next target" onClick={() => retargetSelected(1)} />
        </>
      )}
      <IconButton icon={TrashIcon} variant="danger" aria-label="Remove skill" onClick={() => removePlacement(placement.id)} />
    </div>
  );
}
