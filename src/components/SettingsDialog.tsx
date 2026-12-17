import { useState } from "react";
import { Dialog, FormControl, Stack, TextInput } from "@primer/react";
import { usePlanStore, DEFAULT_SETTINGS } from "../state/planStore.ts";

interface Props {
  onClose: () => void;
}

const parse = (s: string) => (s.trim() === "" ? NaN : Number(s));

export function SettingsDialog({ onClose }: Props) {
  const settings = usePlanStore((s) => s.plan?.settings ?? DEFAULT_SETTINGS);
  const setSettings = usePlanStore((s) => s.setSettings);
  const [prepull, setPrepull] = useState(String(settings.prepullSec));
  const [potency, setPotency] = useState(String(settings.shieldPotencyToHp));

  const prepullN = parse(prepull);
  const potencyN = parse(potency);
  const prepullErr = !Number.isFinite(prepullN) || prepullN < 0 || prepullN > 30 ? "Enter 0–30 seconds." : null;
  const potencyErr = !Number.isFinite(potencyN) || potencyN <= 0 ? "Enter a positive number." : null;

  const save = () => {
    if (prepullErr || potencyErr) return;
    setSettings({ prepullSec: prepullN, shieldPotencyToHp: potencyN });
    onClose();
  };

  return (
    <Dialog
      title="Plan settings"
      onClose={onClose}
      width="medium"
      footerButtons={[
        { content: "Cancel", onClick: onClose },
        { content: "Save", buttonType: "primary", onClick: save, disabled: Boolean(prepullErr || potencyErr) },
      ]}
    >
      <Stack gap="normal">
        <FormControl>
          <FormControl.Label>Prepull (seconds)</FormControl.Label>
          <FormControl.Caption>How long before the pull you can place skills. Lowering it removes skills placed earlier.</FormControl.Caption>
          <TextInput inputMode="decimal" value={prepull} onChange={(e) => setPrepull(e.target.value)} block />
          {prepullErr && <FormControl.Validation variant="error">{prepullErr}</FormControl.Validation>}
        </FormControl>
        <FormControl>
          <FormControl.Label>Shield HP per potency</FormControl.Label>
          <FormControl.Caption>
            Converts potency shields (Divine Benison, Holos, Bloodwhetting…) to HP. This depends on gear; ~50 is a rough level-100 estimate.
          </FormControl.Caption>
          <TextInput inputMode="decimal" value={potency} onChange={(e) => setPotency(e.target.value)} block />
          {potencyErr && <FormControl.Validation variant="error">{potencyErr}</FormControl.Validation>}
        </FormControl>
      </Stack>
    </Dialog>
  );
}
