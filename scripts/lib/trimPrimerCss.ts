import type { BunPlugin } from "bun";

/** Matches CSS shipped by @primer/react (not @primer/primitives, whose variables are always needed). */
const PRIMER_REACT_CSS = /[\\/]@primer[\\/]react[\\/].*\.css$/;

/**
 * Whether a stylesheet belongs to a Primer component the bundle doesn't use: none of its generated
 * `prc-*` class names appear in the bundled JS. Anything uncertain (no such classes) counts as used.
 */
export function isUnusedPrimerCss(path: string, css: string, js: string): boolean {
  if (!PRIMER_REACT_CSS.test(path)) return false;
  const classes = new Set([...css.matchAll(/\.(prc-[\w-]+)/g)].map((m) => m[1]!));
  return classes.size > 0 && ![...classes].some((c) => js.includes(c));
}

/**
 * Bun plugin that empties unused Primer stylesheets. @primer/react marks its CSS as having side
 * effects, so the bundler keeps every component's CSS even after dropping the component's JS.
 * `js` is the bundled JS of a first build; paths of emptied files are added to `dropped`.
 */
export function trimPrimerCss(js: string, dropped: Set<string>): BunPlugin {
  return {
    name: "trim-primer-css",
    setup(build) {
      build.onLoad({ filter: PRIMER_REACT_CSS }, async ({ path }) => {
        const css = await Bun.file(path).text();
        const unused = isUnusedPrimerCss(path, css, js);
        if (unused) dropped.add(path);
        return { contents: unused ? "" : css, loader: "css" };
      });
    },
  };
}
