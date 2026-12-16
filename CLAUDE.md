# anotha-mit-planner

FFXIV raid mitigation planner. A fully static React + GitHub Primer SPA, built with Bun and deployed to GitHub Pages. There is no backend: plans live in localStorage, share links and JSON files.

## Commands
- `bun install`: install dependencies
- `bun run dev`: dev server with HMR at http://localhost:3000 (`scripts/dev.ts`)
- `bun run build`: static build to `dist/` (`scripts/build.ts`)
- `bun run preview`: serve `dist/` under `/anotha-mit-planner/`, as Pages does (http://localhost:4173/anotha-mit-planner/)
- `bun test`: unit tests (`tests/`, bun:test)
- `bun run typecheck`: `tsc --noEmit`

## Layout
- `src/`: React SPA. `index.html` is the Bun HTML entrypoint, and `main.tsx` mounts Primer `ThemeProvider` + `BaseStyles`.
- `shared/`: pure TypeScript domain logic (types, schemas, mitigation engine). It has no DOM access.
- `data/timelines/`: static fight timeline JSON, generated offline by the external FFLogs scripts and committed. Copied to `dist/data/timelines/` at build time.
- `data/jobs/`: job skill definitions (bundled).
- `scripts/`: dev, build and preview tooling.

## Rules
- The site must stay static and GitHub Pages compatible: no server APIs at runtime.
- Use relative asset URLs only (`assetUrl()` in `src/lib/basePath.ts`), because the site is served from `/<repo>/`.
- Routing is hash-based (`#...`). Do not add path routes.
- Use Primer components and `--*` design tokens from `@primer/primitives`. Do not hard-code colors.
