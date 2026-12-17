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
 * Asset URLs are emitted relative, so the bundle works from any sub-path
 * (e.g. https://<user>.github.io/<repo>/) without configuring a base path.
 */
import { cp, rm } from "node:fs/promises";
import { relative, resolve } from "node:path";

const root = `${import.meta.dir}/..`;
const outdir = resolve(root, "dist");

await rm(outdir, { recursive: true, force: true });

const result = await Bun.build({
  entrypoints: [`${root}/src/index.html`],
  outdir,
  target: "browser",
  minify: true,
  sourcemap: "linked",
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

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
