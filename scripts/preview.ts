/**
 * Serve dist/ under a sub-path, the way GitHub Pages hosts a project site,
 * to check the production build before deploying.
 *   bun run build && bun run preview   ->  http://localhost:4173/anotha-mit-planner/
 */
import { serveFrom } from "./staticFiles.ts";

const base = `/${(Bun.env.BASE_PATH ?? "anotha-mit-planner").replace(/^\/+|\/+$/g, "")}/`;
const distDir = `${import.meta.dir}/../dist`;

const server = Bun.serve({
  port: Number(Bun.env.PORT ?? 4173),
  async fetch(req) {
    const { pathname } = new URL(req.url);
    if (pathname === base.slice(0, -1)) return Response.redirect(base, 301);
    if (!pathname.startsWith(base)) return new Response("Not found (outside base path)", { status: 404 });
    const sub = pathname.slice(base.length) || "index.html";
    const res = await serveFrom(distDir, sub);
    return res.status === 404 ? serveFrom(distDir, "404.html") : res;
  },
});

console.log(`Preview: ${new URL(base, server.url)}`);
