import { Dialog } from "@primer/react";
import { scoped } from "../lib/scopedClasses.ts";
import { KEYBOARD_LEAD_SEC } from "../state/planStore.ts";
import "./ShortcutsDialog.css";

const styles = scoped("ks");

/** Dispatched on window by the global "?" shortcut. */
export const OPEN_SHORTCUTS_EVENT = "amp:open-shortcuts";

const SHORTCUTS: [keys: string[], action: string][] = [
  [["Click", "Enter"], `On a skill: place it ${KEYBOARD_LEAD_SEC}s before the pinned boss ability (else at 0:00)`],
  [["Click", "Enter"], "On a boss ability: pin it (shows its breakdown)"],
  [["Tab"], "Move between skills, boss abilities and placed skills"],
  [["←", "→"], "Move the selected skill by 1s"],
  [["Shift+←", "Shift+→"], "Move by 5s"],
  [["Alt+←", "Alt+→"], "Move by 0.1s"],
  [["↑", "↓"], "Change the target of a targeted skill"],
  [["Delete"], "Remove the selected skill"],
  [["Esc"], "Clear the selection and pin"],
  [["Ctrl+Z"], "Undo"],
  [["Ctrl+Shift+Z", "Ctrl+Y"], "Redo"],
  [["Ctrl+wheel"], "Zoom the timeline"],
  [["?"], "Show this list"],
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Keyboard shortcuts" onClose={onClose} width="large">
      <table className={styles.table}>
        <tbody>
          {SHORTCUTS.map(([keys, action]) => (
            <tr key={action}>
              <td className={styles.keys}>
                {keys.map((k, i) => (
                  <span key={k}>
                    {i > 0 && " / "}
                    <kbd className={styles.kbd}>{k}</kbd>
                  </span>
                ))}
              </td>
              <td>{action}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Dialog>
  );
}
