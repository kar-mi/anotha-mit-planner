import { resolve, sep } from "node:path";

/**
 * Serve a file from `rootDir` for a URL sub-path, refusing anything that
 * escapes the directory. Returns 404 for missing files.
 */
export async function serveFrom(rootDir: string, subPath: string): Promise<Response> {
  const root = resolve(rootDir);
  const target = resolve(root, decodeURIComponent(subPath).replace(/^\/+/, ""));
  if (target !== root && !target.startsWith(root + sep)) {
    return new Response("Forbidden", { status: 403 });
  }
  const file = Bun.file(target);
  if (!(await file.exists())) return new Response("Not found", { status: 404 });
  return new Response(file);
}
