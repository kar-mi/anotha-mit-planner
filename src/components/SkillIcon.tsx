import { useState } from "react";
import type { Skill } from "../../shared/types.ts";
import { assetUrl } from "../lib/basePath.ts";

/** A skill's game icon (data/icons/<id>.png). Renders nothing if the skill has none or it fails to load. */
export function SkillIcon({ skill, size }: { skill: Skill; size: number }) {
  const [failed, setFailed] = useState(false);
  if (!skill.icon || failed) return null;
  return (
    <img
      src={assetUrl(`data/icons/${skill.icon}`)}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
      style={{ flex: "none", borderRadius: 2 }}
    />
  );
}
