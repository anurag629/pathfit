import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll } from "vitest";
import { REPO_ROOT } from "../common.ts";

export { PLATFORM, percentile, REPO_ROOT, record, SPIKE_ROOT, seededRandom } from "../common.ts";

export const SCRIPTS = join(import.meta.dirname, "scripts");

/** The Relate CLI: $RELATE_BIN, then the repo's pinned install in .bin/, then PATH. */
export function relateBin(): string | undefined {
  const fromEnv = process.env.RELATE_BIN;
  if (fromEnv && existsSync(fromEnv)) return fromEnv;
  const pinned = join(REPO_ROOT, ".bin", "relate");
  if (existsSync(pinned)) return pinned;
  const onPath = spawnSync("sh", ["-c", "command -v relate"], { encoding: "utf8" });
  return onPath.status === 0 ? onPath.stdout.trim() : undefined;
}

const tempDirs: string[] = [];
afterAll(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

export function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "relate-spike-"));
  tempDirs.push(dir);
  return dir;
}

export interface CliResult {
  code: number;
  stdout: string;
  stderr: string;
}

export function runRelate(args: string[]): CliResult {
  const bin = relateBin();
  if (!bin) throw new Error("The Relate CLI isn't installed. Run: node tools/relate/install.mjs");
  const result = spawnSync(bin, args, {
    encoding: "utf8",
    env: { ...process.env, DO_NOT_TRACK: "1" },
    timeout: 120_000,
  });
  return { code: result.status ?? -1, stdout: result.stdout, stderr: result.stderr };
}

/** Runs one statement through the CLI in envelope mode and returns the parsed rows. */
export function cliRows(args: string[], statement: string): Record<string, unknown>[] {
  const result = runRelate([...args, "--mode", "envelope", statement]);
  if (result.code !== 0)
    throw new Error(`relate exited ${result.code}: ${result.stderr || result.stdout}`);
  return JSON.parse(result.stdout).rows;
}

/** Runs a Cypher statement against a store in a separate Node process, which then exits. */
export function writeInChild(store: string, cypher: string): void {
  const result = spawnSync(process.execPath, [join(SCRIPTS, "write-once.mjs")], {
    encoding: "utf8",
    env: { ...process.env, STORE: store, CYPHER: cypher },
    timeout: 60_000,
  });
  if (result.status !== 0) throw new Error(`child write failed: ${result.stderr}`);
}

/** Starts a child that opens a store for writing and keeps it open until killed. */
export async function holdStore(store: string): Promise<ChildProcess> {
  const child = spawn(process.execPath, [join(SCRIPTS, "hold-store.mjs")], {
    env: { ...process.env, STORE: store },
    stdio: ["ignore", "pipe", "pipe"],
  });
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("store holder didn't start")), 30_000);
    child.stdout?.on("data", (chunk: Buffer) => {
      if (chunk.toString().includes("ready")) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.on("exit", (code) => reject(new Error(`store holder exited early with ${code}`)));
  });
  return child;
}

export function sha256File(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
