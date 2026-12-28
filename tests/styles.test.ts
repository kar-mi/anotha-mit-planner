import { describe, expect, test } from "bun:test";
import { scoped } from "../src/lib/scopedClasses.ts";

describe("styles", () => {
  test("scoped() prefixes class names", () => {
    const s = scoped("ed");
    expect(s.panel).toBe("ed-panel");
    expect(`${s.hpFill} ${s.hpLow}`).toBe("ed-hpFill ed-hpLow");
  });

  test("no CSS modules in src (Bun's dev server leaves them unbound)", async () => {
    const offenders: string[] = [];
    for await (const file of new Bun.Glob("src/**/*.{ts,tsx,css}").scan({ cwd: `${import.meta.dir}/..` })) {
      const text = await Bun.file(`${import.meta.dir}/../${file}`).text();
      if (file.endsWith(".module.css") || /^import\b[^;]*\.module\.css["']/m.test(text)) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });

  test("every class used via scoped() is defined in that component's CSS", async () => {
    const root = `${import.meta.dir}/..`;
    const pairs: [string[], string, string][] = [
      [["src/components/PartyPanel.tsx"], "src/components/PartyPanel.css", "pp"],
      [["src/components/SkillPalette.tsx"], "src/components/SkillPalette.css", "sp"],
      [["src/components/SelectionBar.tsx"], "src/components/SelectionBar.css", "sb"],
      [["src/components/EventDetails.tsx"], "src/components/EventDetails.css", "ed"],
      [["src/components/DamageTable.tsx"], "src/components/DamageTable.css", "dt"],
      [["src/components/MyPlansDialog.tsx"], "src/components/MyPlansDialog.css", "mp"],
      [["src/components/Field.tsx"], "src/components/Field.css", "fd"],
      [["src/components/ShortcutsDialog.tsx"], "src/components/ShortcutsDialog.css", "ks"],
      [["src/components/SkillCatalog.tsx"], "src/components/SkillCatalog.css", "sc"],
      [["src/components/Timeline/Timeline.tsx", "src/components/Timeline/Lane.tsx"], "src/components/Timeline/Timeline.css", "tl"],
    ];
    const missing: string[] = [];
    for (const [tsxFiles, cssFile, prefix] of pairs) {
      const css = await Bun.file(`${root}/${cssFile}`).text();
      for (const f of tsxFiles) {
        const src = await Bun.file(`${root}/${f}`).text();
        for (const [, name] of src.matchAll(/styles\.(\w+)/g)) {
          if (!css.includes(`.${prefix}-${name}`)) missing.push(`${f}: .${prefix}-${name}`);
        }
      }
    }
    expect([...new Set(missing)]).toEqual([]);
  });
});
