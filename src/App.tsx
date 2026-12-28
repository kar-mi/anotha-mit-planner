import { useEffect, useMemo, useState } from "react";
import {
  DndContext, DragOverlay, MouseSensor, TouchSensor, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { Banner, PageLayout, Spinner, Stack, Text } from "@primer/react";
import { UnderlinePanels } from "@primer/react/experimental";
import { computeTimeline, type HitResult } from "../shared/mitigation.ts";
import type { Placement } from "../shared/types.ts";
import { CATALOG } from "../data/jobs/index.ts";
import { DamageTable } from "./components/DamageTable.tsx";
import { EventDetails } from "./components/EventDetails.tsx";
import { Header } from "./components/Header.tsx";
import { OPEN_SHORTCUTS_EVENT } from "./components/ShortcutsDialog.tsx";
import { PartyPanel } from "./components/PartyPanel.tsx";
import { SelectionBar } from "./components/SelectionBar.tsx";
import { SkillChip, SkillPalette, type PaletteDragData } from "./components/SkillPalette.tsx";
import { SkillCatalogButton } from "./components/SkillCatalog.tsx";
import { Timeline } from "./components/Timeline/Timeline.tsx";
import type { LaneDropData, PlacementDragData } from "./components/Timeline/Lane.tsx";
import { gridStep, snapTo, xToTime } from "./components/Timeline/layout.ts";
import { isTargeted } from "./lib/format.ts";
import { NARROW_QUERY, useNarrow } from "./lib/useNarrow.ts";
import { newPlacementId, usePlanStore } from "./state/planStore.ts";

type DragData = PaletteDragData | PlacementDragData;
/** "skills" and "party" are tabs only on narrow screens; wider ones show them in the side pane. */
type Tab = "skills" | "party" | "breakdown" | "table";

function useKeyboardShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      // Leave keys alone in text fields, menus and dialogs (they have their own arrow/Esc handling).
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role=menu], [role=listbox], [role=dialog], [role=alertdialog]")) return;
      const s = usePlanStore.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        s.redo();
      } else if (e.key.startsWith("Arrow") && s.selectedPlacementId && !mod) {
        e.preventDefault();
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          const step = e.shiftKey ? 5 : e.altKey ? 0.1 : 1;
          s.nudgeSelected(e.key === "ArrowLeft" ? -step : step);
        } else {
          s.retargetSelected(e.key === "ArrowDown" ? 1 : -1);
        }
      } else if (e.key === "?" && !mod) {
        e.preventDefault();
        window.dispatchEvent(new Event(OPEN_SHORTCUTS_EVENT));
      } else if ((e.key === "Delete" || e.key === "Backspace") && s.selectedPlacementId) {
        e.preventDefault();
        s.removePlacement(s.selectedPlacementId);
      } else if (e.key === "Escape") {
        s.selectPlacement(null);
        s.pinEvent(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

export function App() {
  const timeline = usePlanStore((s) => s.timeline);
  const plan = usePlanStore((s) => s.plan);
  const error = usePlanStore((s) => s.error);
  const loading = usePlanStore((s) => s.loading);
  const index = usePlanStore((s) => s.index);
  const notice = usePlanStore((s) => s.notice);
  const showSharedBanner = usePlanStore((s) => s.source === "shared" && s.savedId === null);
  const [dragSkillId, setDragSkillId] = useState<string | null>(null);

  useKeyboardShortcuts();

  // Success notices are confirmations only; clear them after a moment.
  useEffect(() => {
    if (notice?.variant !== "success") return;
    const t = setTimeout(() => {
      if (usePlanStore.getState().notice === notice) usePlanStore.getState().setNotice(null);
    }, 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const narrow = useNarrow();
  const [tab, setTab] = useState<Tab>(() => (window.matchMedia(NARROW_QUERY).matches ? "skills" : "breakdown"));
  const shownTab: Tab = !narrow && (tab === "skills" || tab === "party") ? "breakdown" : tab;

  const results = useMemo(() => {
    const map = new Map<string, HitResult>();
    if (timeline && plan) for (const r of computeTimeline(timeline, plan, CATALOG)) map.set(r.event.id, r);
    return map;
  }, [timeline, plan]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    // Press and hold to drag, so a swipe that starts on a skill still scrolls.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );

  const onDragStart = (e: DragStartEvent) => {
    const data = e.active.data.current as DragData | undefined;
    setDragSkillId(data?.type === "skill" ? data.skillId : null);
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragSkillId(null);
    const s = usePlanStore.getState();
    const data = active.data.current as DragData | undefined;
    const lane = over?.data.current as LaneDropData | undefined;
    const rect = active.rect.current.translated;
    if (!data || !lane || !over || !rect || !s.plan) return;

    const tSec = snapTo(xToTime(rect.left - over.rect.left, s.plan.settings.prepullSec, s.pxPerSec), gridStep(s.pxPerSec));

    if (data.type === "skill") {
      const skill = CATALOG.byId.get(data.skillId);
      if (!skill) return;
      const placement: Placement = { id: newPlacementId(), slot: data.casterSlot, skillId: skill.id, tSec };
      if (isTargeted(skill) && lane.slot !== data.casterSlot) placement.targetSlot = lane.slot;
      s.upsertPlacement(placement);
    } else {
      const existing = s.plan.placements.find((p) => p.id === data.placementId);
      const skill = existing && CATALOG.byId.get(existing.skillId);
      if (!existing || !skill) return;
      const moved: Placement = { ...existing, tSec };
      // Dropping a targeted skill on another member's lane retargets it; within the caster's lane it keeps its target.
      if (isTargeted(skill) && lane.slot !== existing.slot) moved.targetSlot = lane.slot;
      s.upsertPlacement(moved);
    }
  };

  const dragSkill = dragSkillId ? CATALOG.byId.get(dragSkillId) : undefined;

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragSkillId(null)}>
      <PageLayout containerWidth="full" padding="normal">
        <PageLayout.Header>
          <Header />
        </PageLayout.Header>

        {!narrow && (
          <PageLayout.Pane position="start" width="medium" aria-label="Party and skills">
            <Stack gap="spacious">
              <PartyPanel />
              <SkillPalette />
              <SkillCatalogButton />
            </Stack>
          </PageLayout.Pane>
        )}

        <PageLayout.Content width="full">
          <Stack gap="normal">
            {error && (
              <Banner
                variant="critical"
                title="Something went wrong"
                description={error}
                primaryAction={<Banner.PrimaryAction onClick={() => location.reload()}>Reload</Banner.PrimaryAction>}
              />
            )}
            {notice && (
              <Banner
                variant={notice.variant}
                title={notice.title}
                description={notice.lines.length > 0 ? notice.lines.join(" · ") : undefined}
                onDismiss={() => usePlanStore.getState().setNotice(null)}
              />
            )}
            {showSharedBanner && (
              <Banner
                variant="info"
                title="You're viewing a shared plan"
                description="Edits stay in this browser's autosaved draft. Use “Save to my plans” in the header to keep a copy."
                onDismiss={() => usePlanStore.setState({ source: "new" })}
              />
            )}
            {timeline?.events.some((e) => e.placeholder) && (
              <Banner
                variant="warning"
                title="Placeholder damage"
                description="This timeline's damage values are stand-ins, not real fight data. Mitigation timing works, but the HP numbers are only illustrative."
              />
            )}
            {loading && !timeline && (
              <Stack direction="horizontal" align="center" gap="condensed">
                <Spinner size="small" />
                <Text className="fgColor-muted">Loading fight…</Text>
              </Stack>
            )}
            {index && index.categories.length === 0 && (
              <Banner variant="info" title="No fights yet" description="No fight timelines have been published yet." />
            )}
            {timeline && plan && plan.placements.length === 0 && (
              <Text as="p" size="small" className="fgColor-muted">
                {narrow ? (
                  <>
                    Tap a party member's name on the timeline, tap a boss ability, then tap a skill below to place it just
                    before that hit. Press and hold a skill to drag it.
                  </>
                ) : (
                  <>
                    Pick a party member on the left, then drag their skills onto the timeline (or click a skill to place it).
                    Hover a boss ability to see the damage everyone takes; press <kbd>?</kbd> for keyboard shortcuts.
                  </>
                )}
              </Text>
            )}
            <Timeline results={results} />
            <SelectionBar />
            {timeline && plan && (
              <UnderlinePanels
                aria-label={narrow ? "Skills, party and results" : "Results"}
                value={shownTab}
                onChange={({ value }) => setTab(value as Tab)}
              >
                {narrow && <UnderlinePanels.Tab value="skills">Skills</UnderlinePanels.Tab>}
                {narrow && <UnderlinePanels.Tab value="party">Party</UnderlinePanels.Tab>}
                <UnderlinePanels.Tab value="breakdown">{narrow ? "Breakdown" : "Hit breakdown"}</UnderlinePanels.Tab>
                <UnderlinePanels.Tab value="table" counter={[...results.values()].filter((r) => r.hasDamage).length}>
                  {narrow ? "Damage" : "Damage table"}
                </UnderlinePanels.Tab>
                {narrow && (
                  <UnderlinePanels.Panel value="skills">
                    <Stack gap="normal">
                      <SkillPalette />
                      <SkillCatalogButton />
                    </Stack>
                  </UnderlinePanels.Panel>
                )}
                {narrow && (
                  <UnderlinePanels.Panel value="party">
                    <PartyPanel />
                  </UnderlinePanels.Panel>
                )}
                <UnderlinePanels.Panel value="breakdown">
                  <EventDetails results={results} />
                </UnderlinePanels.Panel>
                <UnderlinePanels.Panel value="table">
                  <DamageTable results={results} />
                </UnderlinePanels.Panel>
              </UnderlinePanels>
            )}
          </Stack>
        </PageLayout.Content>
      </PageLayout>

      <DragOverlay dropAnimation={null}>{dragSkill ? <SkillChip skill={dragSkill} overlay /> : null}</DragOverlay>
    </DndContext>
  );
}
