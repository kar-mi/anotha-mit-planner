import { useRef, type ReactElement } from "react";
import { importPlanFile } from "../lib/planIO.ts";

/** A hidden file input for importing plan files. Render `input`, call `open()` from a button. */
export function useImportPicker(onImported?: (count: number) => void): { open: () => void; input: ReactElement } {
  const ref = useRef<HTMLInputElement>(null);
  const input = (
    <input
      ref={ref}
      type="file"
      accept=".json,application/json"
      hidden
      aria-hidden
      onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = ""; // allow re-importing the same file
        if (file) onImported?.(await importPlanFile(file));
      }}
    />
  );
  return { open: () => ref.current?.click(), input };
}
