import { useEffect, useState } from "react";
import { ActionList, ActionMenu, Button, Heading, IconButton, Label, Stack, TextInput, useConfirm } from "@primer/react";
import {
  FileIcon, GearIcon, KebabHorizontalIcon, RedoIcon, ShareIcon, TrashIcon, UndoIcon,
  ZoomInIcon, ZoomOutIcon, DuplicateIcon, FileDirectoryIcon, QuestionIcon,
} from "@primer/octicons-react";
import { hasUnsavedWork } from "../state/persistence.ts";
import { useNarrow } from "../lib/useNarrow.ts";
import { usePlanStore } from "../state/planStore.ts";
import { FightPicker } from "./FightPicker.tsx";
import { MyPlansDialog } from "./MyPlansDialog.tsx";
import { SettingsDialog } from "./SettingsDialog.tsx";
import { ShareDialog } from "./ShareDialog.tsx";
import { OPEN_SHORTCUTS_EVENT, ShortcutsDialog } from "./ShortcutsDialog.tsx";

function PlanNameInput() {
  const name = usePlanStore((s) => s.plan?.name ?? "");
  const hasPlan = usePlanStore((s) => s.plan !== null);
  const [draft, setDraft] = useState(name);
  useEffect(() => setDraft(name), [name]);
  const commit = () => usePlanStore.getState().setPlanName(draft);

  return (
    <TextInput
      aria-label="Plan name"
      placeholder="Untitled plan"
      size="small"
      maxLength={100}
      disabled={!hasPlan}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(name);
          e.currentTarget.blur();
        }
      }}
    />
  );
}

function SaveState() {
  const status = usePlanStore((s) => {
    if (!s.plan) return null;
    if (s.savedId) return s.plan === s.savedPlan ? "saved" : "modified";
    return s.source === "shared" ? "shared" : s.source === "file" ? "imported" : null;
  });
  if (status === "saved") return <Label variant="success">Saved</Label>;
  if (status === "modified") return <Label variant="attention">Unsaved changes</Label>;
  if (status === "shared") return <Label variant="accent">Shared copy</Label>;
  if (status === "imported") return <Label variant="accent">Imported</Label>;
  return null;
}

type DialogName = "settings" | "share" | "plans" | "shortcuts" | null;

export function Header() {
  const canUndo = usePlanStore((s) => s.past.length > 0);
  const canRedo = usePlanStore((s) => s.future.length > 0);
  const hasPlacements = usePlanStore((s) => (s.plan?.placements.length ?? 0) > 0);
  const hasPlan = usePlanStore((s) => s.plan !== null);
  const isSaved = usePlanStore((s) => s.savedId !== null);
  const pxPerSec = usePlanStore((s) => s.pxPerSec);
  const { undo, redo, clearPlacements, setZoom, saveToLibrary, newPlan } = usePlanStore.getState();
  const [dialog, setDialog] = useState<DialogName>(null);
  const confirm = useConfirm();
  const narrow = useNarrow();

  useEffect(() => {
    const open = () => setDialog((d) => d ?? "shortcuts");
    window.addEventListener(OPEN_SHORTCUTS_EVENT, open);
    return () => window.removeEventListener(OPEN_SHORTCUTS_EVENT, open);
  }, []);

  const guard = async (action: string) =>
    !hasUnsavedWork() ||
    confirm({
      title: "Discard unsaved changes?",
      content: `Your current plan has changes that aren't saved to My plans. ${action} anyway?`,
      confirmButtonContent: action,
      confirmButtonType: "danger",
    });

  const removeAll = async () => {
    const ok = await confirm({
      title: "Remove all skills?",
      content: "Every placed skill is removed from this plan. You can undo this with Ctrl+Z.",
      confirmButtonContent: "Remove all",
      confirmButtonType: "danger",
    });
    if (ok) clearPlacements();
  };

  return (
    <Stack direction="horizontal" align="center" justify="space-between" wrap="wrap" gap="condensed">
      <Stack direction="horizontal" align="center" gap="normal" wrap="wrap">
        <Heading as="h1" variant="medium">
          Mitigation Planner
        </Heading>
        <FightPicker beforeSwitch={() => guard("Switch fight")} />
        <PlanNameInput />
        <SaveState />
      </Stack>
      <Stack direction="horizontal" align="center" gap="condensed" wrap="wrap">
        <IconButton icon={ZoomOutIcon} aria-label="Zoom out" onClick={() => setZoom(pxPerSec / 1.25)} />
        <IconButton icon={ZoomInIcon} aria-label="Zoom in" onClick={() => setZoom(pxPerSec * 1.25)} />
        <IconButton icon={UndoIcon} aria-label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo} />
        <IconButton icon={RedoIcon} aria-label="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={redo} />
        {!narrow && (
          <Button variant="danger" leadingVisual={TrashIcon} disabled={!hasPlacements} onClick={() => void removeAll()}>
            Remove all skills
          </Button>
        )}
        <Button variant="primary" disabled={!hasPlan} onClick={() => saveToLibrary()}>
          {isSaved ? "Save" : "Save to my plans"}
        </Button>
        <Button leadingVisual={ShareIcon} disabled={!hasPlan} onClick={() => setDialog("share")}>
          Share
        </Button>
        {!narrow && (
          <Button leadingVisual={FileDirectoryIcon} onClick={() => setDialog("plans")}>
            My plans
          </Button>
        )}
        <ActionMenu>
          <ActionMenu.Anchor>
            <IconButton icon={KebabHorizontalIcon} aria-label="More plan actions" />
          </ActionMenu.Anchor>
          <ActionMenu.Overlay width="medium">
            <ActionList>
              <ActionList.Item disabled={!hasPlan} onSelect={async () => (await guard("Start new plan")) && newPlan()}>
                <ActionList.LeadingVisual>
                  <FileIcon />
                </ActionList.LeadingVisual>
                New plan
              </ActionList.Item>
              <ActionList.Item disabled={!isSaved} onSelect={() => saveToLibrary({ asCopy: true })}>
                <ActionList.LeadingVisual>
                  <DuplicateIcon />
                </ActionList.LeadingVisual>
                Save as copy
              </ActionList.Item>
              {narrow && (
                <>
                  <ActionList.Item onSelect={() => setDialog("plans")}>
                    <ActionList.LeadingVisual>
                      <FileDirectoryIcon />
                    </ActionList.LeadingVisual>
                    My plans
                  </ActionList.Item>
                  <ActionList.Item disabled={!hasPlan} onSelect={() => setDialog("settings")}>
                    <ActionList.LeadingVisual>
                      <GearIcon />
                    </ActionList.LeadingVisual>
                    Plan settings
                  </ActionList.Item>
                  <ActionList.Item onSelect={() => setDialog("shortcuts")}>
                    <ActionList.LeadingVisual>
                      <QuestionIcon />
                    </ActionList.LeadingVisual>
                    Keyboard shortcuts
                  </ActionList.Item>
                  <ActionList.Divider />
                  <ActionList.Item variant="danger" disabled={!hasPlacements} onSelect={() => void removeAll()}>
                    <ActionList.LeadingVisual>
                      <TrashIcon />
                    </ActionList.LeadingVisual>
                    Remove all skills
                  </ActionList.Item>
                </>
              )}
            </ActionList>
          </ActionMenu.Overlay>
        </ActionMenu>
        {!narrow && (
          <>
            <IconButton icon={QuestionIcon} aria-label="Keyboard shortcuts (?)" onClick={() => setDialog("shortcuts")} />
            <IconButton icon={GearIcon} aria-label="Plan settings" disabled={!hasPlan} onClick={() => setDialog("settings")} />
          </>
        )}
      </Stack>
      {dialog === "settings" && <SettingsDialog onClose={() => setDialog(null)} />}
      {dialog === "share" && <ShareDialog onClose={() => setDialog(null)} />}
      {dialog === "plans" && <MyPlansDialog onClose={() => setDialog(null)} />}
      {dialog === "shortcuts" && <ShortcutsDialog onClose={() => setDialog(null)} />}
    </Stack>
  );
}
