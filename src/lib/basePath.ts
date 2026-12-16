/**
 * Resolve a site-relative path (e.g. "data/timelines/index.json") against the
 * page's base URL. The app is served from a sub-path on GitHub Pages
 * (`/<repo>/`) and uses hash routing, so the document URL always points at the
 * site root and relative resolution works the same locally and in production.
 */
export function assetUrl(path: string, base: string = document.baseURI): string {
  return new URL(path.replace(/^\/+/, ""), base).toString();
}
