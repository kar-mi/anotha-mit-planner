/**
 * Static production build for GitHub Pages.
 *
 * Output (dist/):
 *   index.html + hashed JS/CSS chunks   bundled from src/index.html
 *   404.html                            copy of index.html (deep-link safety net)
 *   data/timelines/*.json               copied from data/timelines
 *   data/icons/*.png                    skill icons, copied from data/icons
 *   .nojekyll                           stop Pages from running Jekyll
 *
 * Builds twice: the first pass (in memory) shows which Primer components the JS
 * uses, and the second leaves out the CSS of the rest.
 *
 * Asset URLs are emitted relative, so the bundle works from any sub-path
 * (e.g. https://<user>.github.io/<repo>/) without configuring a base path.
 */
import { cp, rm } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { trimPrimerCss } from "./lib/trimPrimerCss.ts";

const root = `${import.meta.dir}/..`;
const outdir = resolve(root, "dist");

await rm(outdir, { recursive: true, force: true });

async function bundle(options: Partial<Bun.BuildConfig>) {
  const out = await Bun.build({
    entrypoints: [`${root}/src/index.html`],
    target: "browser",
    minify: true,
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    ...options,
  } as Bun.BuildConfig);
  if (!out.success) {
    for (const log of out.logs) console.error(log);
    process.exit(1);
  }
  return out;
}

const firstPass = await bundle({});
const js = (await Promise.all(firstPass.outputs.filter((o) => o.path.endsWith(".js")).map((o) => o.text()))).join("\n");
const dropped = new Set<string>();
const result = await bundle({ outdir, sourcemap: "linked", plugins: [trimPrimerCss(js, dropped)] });
if (dropped.size === 0) {
  console.error("No unused Primer CSS was found. Its file layout or class prefix may have changed: see scripts/lib/trimPrimerCss.ts");
  process.exit(1);
}
console.log(`Left out ${dropped.size} unused Primer stylesheets`);

await cp(`${root}/data/timelines`, `${outdir}/data/timelines`, {
  recursive: true,
  filter: (src) => !src.endsWith(".md"),
});
await cp(`${root}/data/icons`, `${outdir}/data/icons`, { recursive: true });
await Bun.write(`${outdir}/404.html`, Bun.file(`${outdir}/index.html`));
await Bun.write(`${outdir}/.nojekyll`, "");

for (const output of result.outputs) {
  const kb = (output.size / 1024).toFixed(1);
  console.log(`${relative(outdir, resolve(outdir, output.path)).padEnd(40)} ${kb.padStart(8)} KB`);
}
console.log("Build complete -> dist/");
