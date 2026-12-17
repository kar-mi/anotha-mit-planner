/**
 * Hash routing (GitHub Pages has no server rewrites):
 *   #f=<fightId>   open a fight
 *   #p=<code>      open a shared plan (see shared/share.ts)
 */
export interface HashRoute {
  fight?: string;
  share?: string;
}

export function parseHash(hash: string): HashRoute {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const route: HashRoute = {};
  const fight = params.get("f");
  const share = params.get("p");
  if (fight) route.fight = fight;
  if (share) route.share = share;
  return route;
}

export function formatHash(route: HashRoute): string {
  const parts: string[] = [];
  // Share codes and fight ids are already URL-safe ([A-Za-z0-9_-]); encode anyway for robustness.
  if (route.fight) parts.push(`f=${encodeURIComponent(route.fight)}`);
  if (route.share) parts.push(`p=${encodeURIComponent(route.share)}`);
  return parts.length ? `#${parts.join("&")}` : "";
}

/** Absolute share URL for the current page. */
export function shareUrl(code: string, href = location.href): string {
  const url = new URL(href);
  url.hash = formatHash({ share: code });
  return url.toString();
}

/** Replace the hash without adding a history entry or firing hashchange. */
export function replaceHash(route: HashRoute) {
  const next = formatHash(route);
  if (location.hash === next) return;
  history.replaceState(history.state, "", `${location.pathname}${location.search}${next}`);
}
