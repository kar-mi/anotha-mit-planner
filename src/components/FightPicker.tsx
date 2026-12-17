import { ActionList, ActionMenu } from "@primer/react";
import { usePlanStore } from "../state/planStore.ts";

export function FightPicker() {
  const index = usePlanStore((s) => s.index);
  const timeline = usePlanStore((s) => s.timeline);
  const selectFight = usePlanStore((s) => s.selectFight);

  return (
    <ActionMenu>
      <ActionMenu.Button aria-label="Select fight">{timeline?.name ?? "Select a fight"}</ActionMenu.Button>
      <ActionMenu.Overlay width="medium">
        <ActionList selectionVariant="single">
          {index?.categories.map((cat) => (
            <ActionList.Group key={cat.id}>
              <ActionList.GroupHeading>{cat.name}</ActionList.GroupHeading>
              {cat.timelines.map((t) => (
                <ActionList.Item key={t.id} selected={t.id === timeline?.id} onSelect={() => void selectFight(t.id)}>
                  {t.name}
                </ActionList.Item>
              ))}
            </ActionList.Group>
          ))}
        </ActionList>
      </ActionMenu.Overlay>
    </ActionMenu>
  );
}
