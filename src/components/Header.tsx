import { useState } from "react";
import { Button, Heading, IconButton, Stack } from "@primer/react";
import { GearIcon, RedoIcon, TrashIcon, UndoIcon, ZoomInIcon, ZoomOutIcon } from "@primer/octicons-react";
import { usePlanStore } from "../state/planStore.ts";
import { FightPicker } from "./FightPicker.tsx";
import { SettingsDialog } from "./SettingsDialog.tsx";

export function Header() {
  const canUndo = usePlanStore((s) => s.past.length > 0);
  const canRedo = usePlanStore((s) => s.future.length > 0);
  const hasPlacements = usePlanStore((s) => (s.plan?.placements.length ?? 0) > 0);
  const { undo, redo, clearPlacements, setZoom } = usePlanStore.getState();
  const pxPerSec = usePlanStore((s) => s.pxPerSec);
  const hasPlan = usePlanStore((s) => s.plan !== null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <Stack direction="horizontal" align="center" justify="space-between" wrap="wrap" gap="condensed">
      <Stack direction="horizontal" align="center" gap="normal">
        <Heading as="h1" variant="medium">
          Mitigation Planner
        </Heading>
        <FightPicker />
      </Stack>
      <Stack direction="horizontal" align="center" gap="condensed">
        <IconButton icon={ZoomOutIcon} aria-label="Zoom out" onClick={() => setZoom(pxPerSec / 1.25)} />
        <IconButton icon={ZoomInIcon} aria-label="Zoom in" onClick={() => setZoom(pxPerSec * 1.25)} />
        <IconButton icon={UndoIcon} aria-label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo} />
        <IconButton icon={RedoIcon} aria-label="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={redo} />
        <IconButton icon={GearIcon} aria-label="Plan settings" disabled={!hasPlan} onClick={() => setSettingsOpen(true)} />
        <Button leadingVisual={TrashIcon} variant="danger" disabled={!hasPlacements} onClick={clearPlacements}>
          Clear all
        </Button>
      </Stack>
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
    </Stack>
  );
}
