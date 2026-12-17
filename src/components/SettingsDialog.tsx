import { useState } from "react";
import { Dialog, Stack, TextInput } from "@primer/react";
import { resolveGear } from "../../shared/jobs.ts";
import { Field } from "./Field.tsx";
import { usePlanStore, DEFAULT_SETTINGS } from "../state/planStore.ts";

interface Props {
  onClose: () => void;
}

const parse = (s: string) => (s.trim() === "" ? NaN : Number(s));
/** Blank = use the fight's default; otherwise a positive number. */
const parseOptional = (s: string) => (s.trim() === "" ? undefined : Number(s));
const optionalErr = (n: number | undefined) => (n !== undefined && (!Number.isFinite(n) || n <= 0) ? "Enter a positive number, or leave it blank." : null);

export function SettingsDialog({ onClose }: Props) {
  const settings = usePlanStore((s) => s.plan?.settings ?? DEFAULT_SETTINGS);
  const defaults = usePlanStore((s) => s.timeline?.defaults);
  const setSettings = usePlanStore((s) => s.setSettings);
  const fight = resolveGear(undefined, defaults);
  const [prepull, setPrepull] = useState(String(settings.prepullSec));
  const [potency, setPotency] = useState(settings.shieldPotencyToHp?.toString() ?? "");
  const [tankPotency, setTankPotency] = useState(settings.tankPotencyToHp?.toString() ?? "");

  const prepullN = parse(prepull);
  const potencyN = parseOptional(potency);
  const tankPotencyN = parseOptional(tankPotency);
  const prepullErr = !Number.isFinite(prepullN) || prepullN < 0 || prepullN > 30 ? "Enter 0–30 seconds." : null;
  const potencyErr = optionalErr(potencyN);
  const tankPotencyErr = optionalErr(tankPotencyN);
  const invalid = Boolean(prepullErr || potencyErr || tankPotencyErr);

  const save = () => {
    if (invalid) return;
    setSettings({ prepullSec: prepullN, shieldPotencyToHp: potencyN, tankPotencyToHp: tankPotencyN });
    onClose();
  };

  return (
    <Dialog
      title="Plan settings"
      onClose={onClose}
      width="medium"
      footerButtons={[
        { content: "Cancel", onClick: onClose },
        { content: "Save", buttonType: "primary", onClick: save, disabled: invalid },
      ]}
    >
      <Stack gap="normal">
        <Field
          label="Prepull (seconds)"
          caption="How long before the pull you can place skills. Lowering it removes skills placed earlier."
          error={prepullErr}
        >
          {(p) => (
            <TextInput {...p} inputMode="decimal" value={prepull} onChange={(e) => setPrepull(e.target.value)} block validationStatus={prepullErr ? "error" : undefined} />
          )}
        </Field>
        <Field
          label="Healer shield HP per potency"
          caption={`Converts potency shields cast by healers (Divine Benison, Adloquium, Holos…) to HP. Leave blank for this fight's estimate (${fight.shieldPotencyToHp}), derived from BiS gear.`}
          error={potencyErr}
        >
          {(p) => (
            <TextInput {...p} inputMode="decimal" placeholder={String(fight.shieldPotencyToHp)} value={potency} onChange={(e) => setPotency(e.target.value)} block validationStatus={potencyErr ? "error" : undefined} />
          )}
        </Field>
        <Field
          label="Tank shield HP per potency"
          caption={`Converts potency shields cast by tanks (Guardian, Bloodwhetting, Nascent Flash) to HP. Tanks heal less per potency than healers. Leave blank for this fight's estimate (${fight.tankPotencyToHp}).`}
          error={tankPotencyErr}
        >
          {(p) => (
            <TextInput {...p} inputMode="decimal" placeholder={String(fight.tankPotencyToHp)} value={tankPotency} onChange={(e) => setTankPotency(e.target.value)} block validationStatus={tankPotencyErr ? "error" : undefined} />
          )}
        </Field>
      </Stack>
    </Dialog>
  );
}
