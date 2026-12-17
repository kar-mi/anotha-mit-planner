/**
 * Prefixed class names for plain CSS files: `scoped("ed").panel === "ed-panel"`.
 *
 * We don't use CSS modules because Bun's dev server (1.4.x, HMR) leaves
 * `import styles from "./X.module.css"` unbound for source files, though
 * `bun build` handles them. Each component imports its own `X.css`, where every
 * selector carries the component's prefix.
 */
export function scoped(prefix: string): Readonly<Record<string, string>> {
  return new Proxy({} as Record<string, string>, {
    get: (_t, key) => (typeof key === "string" ? `${prefix}-${key}` : undefined),
  });
}
