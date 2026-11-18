import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

function findRepoRoot(): string {
  let dir = import.meta.dirname;
  while (!existsSync(join(dir, "pnpm-workspace.yaml"))) {
    const parent = dirname(dir);
    if (parent === dir) throw new Error("pnpm-workspace.yaml not found above tools/datagen");
    dir = parent;
  }
  return dir;
}

export const REPO_ROOT = findRepoRoot();
export const DATA = join(REPO_ROOT, "data");
export const SOURCES = join(DATA, "sources");
/** Raw downloads, gitignored: only the derived files next to it are committed. */
export const RAW = join(SOURCES, "raw");
export const BUILD = join(DATA, "build");
export const COMMITTED_STORE = join(DATA, "pathfit.rl");
