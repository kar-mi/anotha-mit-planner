/**
 * Local dev server: Bun bundles src/index.html on the fly with HMR, and
 * data/ is served as-is (mirroring dist/data/ in the static build).
 */
import index from "../src/index.html";
import { serveFrom } from "./staticFiles.ts";

const dataDir = `${import.meta.dir}/../data`;

const server = Bun.serve({
  port: Number(Bun.env.PORT ?? 3000),
  routes: {
    "/": index,
    "/data/*": (req) => serveFrom(dataDir, new URL(req.url).pathname.slice("/data/".length)),
  },
  development: { hmr: true, console: true },
});

console.log(`Dev server: ${server.url}`);
