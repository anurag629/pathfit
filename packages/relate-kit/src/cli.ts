// The Relate CLI, needed for `relate clone` at boot. Installed by tools/relate/install.mjs
// (pinned and verified, D-020) into .bin/relate, or into the image by the Dockerfile.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

/** The repo root: the nearest directory above this file holding pnpm-workspace.yaml. */
export function repoRoot(): string | undefined {
  let dir = import.meta.dirname;
  while (true) {
    if (existsSync(join(dir, "pnpm-workspace.yaml"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

/** $RELATE_BIN, then the repo's pinned .bin/relate, then `relate` on PATH. */
export function relateBin(): string | undefined {
  const fromEnv = process.env.RELATE_BIN;
  if (fromEnv && existsSync(fromEnv)) return fromEnv;
  const root = repoRoot();
  if (root && existsSync(join(root, ".bin", "relate"))) return join(root, ".bin", "relate");
  const onPath = spawnSync("sh", ["-c", "command -v relate"], { encoding: "utf8" });
  return onPath.status === 0 ? onPath.stdout.trim() : undefined;
}

export interface CliResult {
  code: number;
  stdout: string;
  stderr: string;
}

/** Runs the CLI. `input`, when given, is the script it reads on stdin (`relate query`). */
export function runRelate(
  args: string[],
  bin = relateBin(),
  timeoutMs = 300_000,
  input?: string,
): CliResult {
  if (!bin) {
    throw new Error("The Relate CLI isn't installed. Run: node tools/relate/install.mjs");
  }
  const result = spawnSync(bin, args, {
    encoding: "utf8",
    env: { ...process.env, DO_NOT_TRACK: "1" },
    timeout: timeoutMs,
    ...(input === undefined ? {} : { input }),
  });
  return { code: result.status ?? -1, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

/** The CLI's version, or undefined when it isn't installed. */
export function cliVersion(bin = relateBin()): string | undefined {
  if (!bin) return undefined;
  const result = runRelate(["--version", "--json"], bin, 30_000);
  if (result.code !== 0) return undefined;
  try {
    return JSON.parse(result.stdout).version;
  } catch {
    return undefined;
  }
}
