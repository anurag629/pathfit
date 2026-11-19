// Test helpers: a fresh directory store with the Loom DDL applied, removed after the test file.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyDdl, openStore, type Store } from "@pathfit/relate-kit";
import { afterAll } from "vitest";
import { LOOM_DDL } from "../ddl.ts";
import { quietLog } from "./support.ts";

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
