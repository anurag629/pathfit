// P08: serves the built UI (apps/web/dist). A path with a file extension is a file; any other
// path is a screen of the single-page app, so it gets index.html and the app's router takes it
// from there. /api paths never reach this handler.
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import type { Context } from "hono";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".json": "application/json",
  ".map": "application/json",
  ".txt": "text/plain; charset=utf-8",
};

async function fileAt(path: string): Promise<Buffer | undefined> {
  try {
    const info = await stat(path);
    return info.isFile() ? await readFile(path) : undefined;
  } catch {
    return undefined;
  }
}

/** A Hono handler for GET requests outside /api. */
export function webHandler(dir: string) {
  const root = normalize(dir + sep);
  return async (c: Context) => {
    const path = decodeURIComponent(new URL(c.req.url).pathname);
    const ext = extname(path);
    if (ext) {
      const full = normalize(join(root, path));
      // Never outside the build folder, whatever the path says.
      if (!full.startsWith(root)) return c.notFound();
      const body = await fileAt(full);
      if (!body) return c.notFound();
      const immutable = path.startsWith("/assets/");
      return c.body(new Uint8Array(body), 200, {
        "content-type": TYPES[ext] ?? "application/octet-stream",
        "cache-control": immutable ? "public, max-age=31536000, immutable" : "no-cache",
      });
    }
    const index = await fileAt(join(root, "index.html"));
    if (!index) return c.notFound();
    return c.body(new Uint8Array(index), 200, {
      "content-type": TYPES[".html"] as string,
      "cache-control": "no-cache",
    });
  };
}
