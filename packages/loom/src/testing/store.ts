// Test helpers: a fresh directory store with the Loom DDL applied, removed after the test file.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyDdl, openStore, type Store } from "@pathfit/relate-kit";
import { afterAll } from "vitest";
import { LOOM_DDL } from "../ddl.ts";

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

export function tempDir(): string {
  const d = mkdtempSync(join(tmpdir(), "loom-"));
  dirs.push(d);
  return d;
}

export async function tempStore(extraDdl: string[] = []): Promise<Store> {
  const store = openStore(join(tempDir(), "store"), { log: quietLog });
  await applyDdl(store, [...LOOM_DDL, ...extraDdl]);
  return store;
}

export const quietLog = { info() {}, warn() {} };

/** Ids id-1, id-2, ... and a clock that starts at a fixed time and moves on demand. */
export function testClock(start = "2026-11-19T10:00:00.000Z") {
  let ms = Date.parse(start);
  let n = 0;
  return {
    ids: () => `id-${++n}`,
    now: () => ms,
    advance(byMs: number) {
      ms += byMs;
    },
  };
}
