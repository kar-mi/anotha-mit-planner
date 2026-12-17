# anotha-mit-planner

FFXIV raid mitigation planner. A fully static React + GitHub Primer SPA, built with Bun and deployed to GitHub Pages. There is no backend: plans live in localStorage, share links and JSON files.

## Commands
- `bun install`: install dependencies
- `bun run dev`: dev server with HMR at http://localhost:3000 (`scripts/dev.ts`)
- `bun run build`: static build to `dist/` (`scripts/build.ts`)
- `bun run preview`: serve `dist/` under `/anotha-mit-planner/`, as Pages does (http://localhost:4173/anotha-mit-planner/)
- `bun test`: unit tests (`tests/`, bun:test)
- `bun run typecheck`: `tsc --noEmit`
- `bun run validate`: check `data/timelines` and `data/jobs` against the schemas. It warns about placeholder damage.
- `bun run import-timeline <phase.json> --id ... --name ... --boss ... --category ...`: convert raid_analyzer output (see `data/timelines/README.md`)

## Layout
- `src/`: React SPA. `index.html` is the Bun HTML entrypoint, and `main.tsx` mounts Primer `ThemeProvider` + `BaseStyles`.
- `shared/`: pure TypeScript domain logic. It has no DOM access. `schema.ts` holds the zod schemas, the source of truth for timeline, skill and plan shapes; `types.ts` infers the types from them. `mitigation.ts` is the damage engine (`computeTimeline`, `computeHit`). `cooldowns.ts` handles placement validation and charge simulation. `jobs.ts` holds roles, default HP and the `SkillCatalog` interface; `data/jobs` supplies the implementation as `CATALOG`, and `shared/` never imports `data/`.
- `data/timelines/`: static fight timeline JSON, generated offline by the external FFLogs scripts and committed. Copied to `dist/data/timelines/` at build time.
- `data/jobs/`: job skill tables for 7.x, level 100 (bundled). See `data/jobs/README.md` for what is and isn't modelled.
- `scripts/`: dev, build and preview tooling.

## Rules
- The site must stay static and GitHub Pages compatible: no server APIs at runtime.
- Use relative asset URLs only (`assetUrl()` in `src/lib/basePath.ts`), because the site is served from `/<repo>/`.
- Routing is hash-based (`#...`). Do not add path routes.
- Use Primer components and `--*` design tokens from `@primer/primitives`. Do not hard-code colors.

## Known TODOs
- `data/timelines/dancing-mad-p1.json` uses **placeholder damage** (`placeholder: true` on every event). It needs real kind, targets, damage type and unmitigated damage. See `data/timelines/README.md`.
