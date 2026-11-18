// Test helpers for relate-kit. Seeds are built in a child process, so this process never holds
// a lock on the directory that `relate clone` reads.
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll } from "vitest";
import { relateBin, runRelate } from "../cli.ts";

export const SCRIPTS = import.meta.dirname;
export const CLI = relateBin();
export const NO_CLI_MESSAGE =
  "[relate-kit] CLI tests skipped: run `node tools/relate/install.mjs` first";

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

export function tempDir(): string {
  const d = mkdtempSync(join(tmpdir(), "relate-kit-"));
  dirs.push(d);
  return d;
}

/** Runs Cypher statements against a store in a child process, checkpoints, and exits. */
export function writeInChild(store: string, statements: string[]): void {
  const result = spawnSync(process.execPath, [join(SCRIPTS, "build-store.ts"), store], {
    input: JSON.stringify(statements),
    encoding: "utf8",
    timeout: 60_000,
  });
  if (result.status !== 0) throw new Error(`build-store failed: ${result.stderr}`);
}

/** Builds a compact `.rl` seed: statements into a directory store, then `relate clone`. */
export function makeSeed(dir: string, statements: string[]): string {
  const build = join(dir, "seed-build");
  writeInChild(build, statements);
  const seed = join(dir, "seed.rl");
  const result = runRelate(["clone", build, seed]);
  if (result.code !== 0) throw new Error(`relate clone failed: ${result.stderr}`);
  return seed;
}

/** Starts a child script and resolves once it prints `ready`. Lines are collected in `lines`. */
export async function startChild(
  script: string,
  args: string[],
): Promise<{ child: ChildProcess; lines: string[]; exited: Promise<number | null> }> {
  const child = spawn(process.execPath, [join(SCRIPTS, script), ...args], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  const lines: string[] = [];
  let buffer = "";
  const exited = new Promise<number | null>((resolve) => child.on("exit", (code) => resolve(code)));
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${script} didn't get ready`)), 30_000);
    child.stdout?.on("data", (chunk: Buffer) => {
      buffer += chunk.toString();
      const parts = buffer.split("\n");
      buffer = parts.pop() ?? "";
      for (const line of parts) {
        lines.push(line);
        if (line === "ready") {
          clearTimeout(timer);
          resolve();
        }
      }
    });
    let stderr = "";
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`${script} exited early with ${code}: ${stderr}`));
    });
  });
  return { child, lines, exited };
}
