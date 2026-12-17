import { ActionList, ActionMenu } from "@primer/react";
import { usePlanStore } from "../state/planStore.ts";

interface Props {
  /** Resolves false to cancel the switch (e.g. the user declined to discard changes). */
  beforeSwitch?: () => Promise<boolean> | boolean;
}

export function FightPicker({ beforeSwitch }: Props) {
  const index = usePlanStore((s) => s.index);
  const timeline = usePlanStore((s) => s.timeline);
  const selectFight = async (id: string) => {
    if (id === timeline?.id) return;
    if (beforeSwitch && !(await beforeSwitch())) return;
    await usePlanStore.getState().selectFight(id);
  };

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
