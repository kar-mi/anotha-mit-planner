import type { Effect, Skill } from "../../shared/types.ts";

/** m:ss.s, with a leading "-" for prepull. */
export function fmtTime(t: number, decimals = 1): string {
  const sign = t < 0 ? "-" : "";
  const abs = Math.abs(t);
  const m = Math.floor(abs / 60);
  const s = (abs - m * 60).toFixed(decimals).padStart(decimals ? 3 + decimals : 2, "0");
  return `${sign}${m}:${s}`;
}

export const fmtPct = (f: number, decimals = 0) => `${(f * 100).toFixed(decimals)}%`;
export const fmtNum = (n: number) => Math.round(n).toLocaleString("en-US");

const TARGET_LABEL = { self: "self", party: "party", target: "target" } as const;

export function effectSummary(e: Effect): string {
  switch (e.kind) {
    case "mit":
      return `−${fmtPct(e.pct)} ${e.damageType === "all" ? "dmg" : e.damageType} (${TARGET_LABEL[e.target]}, ${e.durationSec}s)`;
    case "shield":
      return `Shield ${e.potency !== undefined ? `${e.potency}p` : `${fmtPct(e.hpPct ?? 0)} ${e.hpOf === "caster" ? "of caster HP" : "HP"}`}${e.stacks ? ` ×${e.stacks + 1}` : ""} (${TARGET_LABEL[e.target]}, ${e.durationSec}s)`;
    case "maxhp":
      return `+${fmtPct(e.pct)} max HP (${TARGET_LABEL[e.target]}, ${e.durationSec}s)`;
    case "invuln":
      return `Invulnerable (${e.durationSec}s)`;
  }
}

export function skillSummary(s: Skill): string {
  const recast = s.gcd ? `GCD (${s.cooldownSec}s)` : `${s.cooldownSec}s recast${s.charges ? `, ${s.charges} charges` : ""}`;
  return [`${s.name}: ${s.effects.map(effectSummary).join(" + ")}`, recast, s.note].filter(Boolean).join(". ");
}

export const longestEffect = (s: Skill) => Math.max(...s.effects.map((e) => e.durationSec));

export const isTargeted = (s: Skill) => s.effects.some((e) => e.target === "target");

/** Short label for bars: initials of multi-word names, else first 4 letters. */
export function abbrev(name: string): string {
  const words = name.split(/[\s-]+/).filter(Boolean);
  return words.length > 1 ? words.map((w) => w[0]!.toUpperCase()).join("").slice(0, 4) : name.slice(0, 4);
}

const RELATIVE_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

/** "3 hours ago", "yesterday", "just now". */
export function fmtRelative(ms: number, now = Date.now(), locale?: string): string {
  const sec = (ms - now) / 1000;
  if (Math.abs(sec) < 45) return "just now";
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  for (const [unit, size] of RELATIVE_UNITS) {
    if (Math.abs(sec) >= size) return rtf.format(Math.round(sec / size), unit);
  }
  return rtf.format(Math.round(sec / 60), "minute");
}
