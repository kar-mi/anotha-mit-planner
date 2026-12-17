import "./MyPlansDialog.css";
import { useMemo, useState } from "react";
import { Button, Dialog, IconButton, Stack, Text, useConfirm } from "@primer/react";
import { DownloadIcon, TrashIcon, UploadIcon } from "@primer/octicons-react";
import { planFileName } from "../../shared/planFile.ts";
import { fmtRelative } from "../lib/format.ts";
import { exportPlans } from "../lib/planIO.ts";
import { scoped } from "../lib/scopedClasses.ts";
import type { SavedPlan } from "../lib/storage.ts";
import { storeDeps, usePlanStore } from "../state/planStore.ts";
import { hasUnsavedWork } from "../state/persistence.ts";
import { useImportPicker } from "./useImportPicker.tsx";

const styles = scoped("mp");

interface Props {
  onClose: () => void;
}

export function MyPlansDialog({ onClose }: Props) {
  const index = usePlanStore((s) => s.index);
  const savedId = usePlanStore((s) => s.savedId);
  const [plans, setPlans] = useState<SavedPlan[]>(() => storeDeps.storage.list());
  const refresh = () => setPlans(storeDeps.storage.list());
  const confirm = useConfirm();
  const importer = useImportPicker((n) => {
    if (n === 1) onClose(); // a single plan opens in the editor
    else refresh();
  });

  const fightName = useMemo(() => {
    const names = new Map<string, string>();
    for (const c of index?.categories ?? []) for (const t of c.timelines) names.set(t.id, t.name);
    return (id: string) => names.get(id) ?? `${id} (unavailable)`;
  }, [index]);

  const open = async (p: SavedPlan) => {
    if (p.id === savedId) return onClose();
    if (
      hasUnsavedWork() &&
      !(await confirm({
        title: "Discard unsaved changes?",
        content: "Your current plan has changes that aren't saved to My plans.",
        confirmButtonContent: "Open anyway",
        confirmButtonType: "danger",
      }))
    )
      return;
    if (await usePlanStore.getState().openSaved(p.id)) onClose();
  };

  const remove = async (p: SavedPlan) => {
    const ok = await confirm({
      title: `Delete "${p.name}"?`,
      content: "This removes it from this browser. Export it first if you want a backup.",
      confirmButtonContent: "Delete",
      confirmButtonType: "danger",
    });
    if (!ok) return;
    usePlanStore.getState().deleteSaved(p.id);
    refresh();
  };

  return (
    <Dialog
      title="My plans"
      subtitle="Saved in this browser only. Export plans to back them up or move them to another device."
      onClose={onClose}
      width="large"
      footerButtons={[{ content: "Close", onClick: onClose }]}
    >
      <Stack gap="normal">
        <Stack direction="horizontal" gap="condensed">
          <Button leadingVisual={UploadIcon} onClick={importer.open}>
            Import plan file…
          </Button>
          <Button
            leadingVisual={DownloadIcon}
            disabled={plans.length === 0}
            onClick={() => exportPlans(plans.map((p) => p.plan), "mitigation-plans.json")}
          >
            Export all
          </Button>
          {importer.input}
        </Stack>

        {plans.length === 0 ? (
          <div className={styles.empty}>
            <Text as="p">No saved plans yet.</Text>
            <Text as="p" size="small">
              Use Save in the header to keep the current plan here.
            </Text>
          </div>
        ) : (
          <ul className={styles.list} aria-label="Saved plans">
            {plans.map((p) => (
              <li key={p.id} className={`${styles.row} ${p.id === savedId ? styles.current : ""}`}>
                <div className={styles.main}>
                  <div className={styles.name} title={p.name}>
                    {p.name}
                    {p.id === savedId && <Text className="fgColor-muted"> (open)</Text>}
                  </div>
                  <div className={styles.meta}>
                    {fightName(p.plan.timelineId)} · {p.plan.placements.length} skills · updated{" "}
                    <time dateTime={new Date(p.updatedAt).toISOString()} title={new Date(p.updatedAt).toLocaleString()}>
                      {fmtRelative(p.updatedAt)}
                    </time>
                  </div>
                </div>
                <Button size="small" onClick={() => void open(p)}>
                  Open
                </Button>
                <IconButton
                  size="small"
                  icon={DownloadIcon}
                  aria-label={`Export ${p.name}`}
                  onClick={() => exportPlans([p.plan], planFileName(p.name))}
                />
                <IconButton
                  size="small"
                  variant="danger"
                  icon={TrashIcon}
                  aria-label={`Delete ${p.name}`}
                  onClick={() => void remove(p)}
                />
              </li>
            ))}
          </ul>
        )}
      </Stack>
    </Dialog>
  );
}
