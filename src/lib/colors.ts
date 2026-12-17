import type { EventKind, Role } from "../../shared/types.ts";

/** Primer functional tokens per role (backgrounds for bars/badges). */
export const ROLE_BG: Record<Role, string> = {
  tank: "var(--bgColor-accent-emphasis)",
  healer: "var(--bgColor-success-emphasis)",
  melee: "var(--bgColor-danger-emphasis)",
  ranged: "var(--bgColor-danger-emphasis)",
  caster: "var(--bgColor-danger-emphasis)",
};

export const KIND_FG: Record<EventKind, string> = {
  raidwide: "var(--fgColor-accent)",
  tankbuster: "var(--fgColor-danger)",
  "shared-tb": "var(--fgColor-severe)",
  stack: "var(--fgColor-success)",
  spread: "var(--fgColor-done)",
  dot: "var(--fgColor-attention)",
  enrage: "var(--fgColor-danger)",
  info: "var(--fgColor-muted)",
};

export const KIND_LABEL_VARIANT = {
  raidwide: "accent",
  tankbuster: "danger",
  "shared-tb": "severe",
  stack: "success",
  spread: "done",
  dot: "attention",
  enrage: "danger",
  info: "secondary",
} as const satisfies Record<EventKind, string>;
