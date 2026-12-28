# anotha-mit-planner

A redesigned FFXIV mitigation planner, inspired by [moon-java/mitigation-planner](https://github.com/moon-java/mitigation-planner). It is a static site built with Bun, React and [GitHub Primer](https://primer.style), and hosted on GitHub Pages.

## Development
```sh
bun install
bun run dev        # http://localhost:3000
bun test
bun run build      # -> dist/
bun run preview    # http://localhost:4173/anotha-mit-planner/
```

To add a fight or update its damage from FFLogs, see [docs/timeline-data.md](docs/timeline-data.md).

## Deployment
`.github/workflows/pages.yml` typechecks, tests and builds on every push and pull request. It deploys `dist/` to GitHub Pages on pushes to `main`. To enable it, go to **Settings → Pages → Source** and select **GitHub Actions**.

## Link
https://kar-mi.github.io/anotha-mit-planner/
