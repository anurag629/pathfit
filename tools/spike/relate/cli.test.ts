// P01.T07: the CLI, clone and compaction, --load, read-only opens, and lock release after a crash.
import { statSync } from "node:fs";
import { join } from "node:path";
import { Database, type RelateError } from "@relate/relate";
import { describe, expect, it } from "vitest";
import {
  cliRows,
  holdStore,
  record,
  relateBin,
  runRelate,
  sha256File,
  sleep,
  tempDir,
  writeInChild,
} from "./helpers.ts";

const LEGACY_FIXTURE =
  "https://github.com/relatedb/relate/blob/main/testdata/stores/v0.16.0/graph.cl";

function seededStore(): string {
  const store = join(tempDir(), "seed.rl");
  writeInChild(
    store,
    "UNWIND range(1, 2000) AS i CREATE (:N {i: i, pad: 'padding padding padding padding padding'})",
  );
  writeInChild(store, "MATCH (n:N) WHERE n.i % 2 = 0 DETACH DELETE n");
  return store;
}

function count(args: string[]): unknown {
  return cliRows(args, "MATCH (n:N) RETURN count(n) AS n")[0]?.n;
}

describe.skipIf(!relateBin())("T07 CLI, clone, load and locks", { timeout: 180_000 }, () => {
  it("runs the pinned CLI version", () => {
    const result = runRelate(["--version", "--json"]);
    expect(result.code).toBe(0);
    const version = JSON.parse(result.stdout);
    record("T07 relate --version --json", version);
    expect(version.version).toBe("1.1.0");
  });

  it("clones .rl to a directory and back, keeping counts and compacting", () => {
    const dir = tempDir();
    const original = seededStore();
    const info = JSON.parse(runRelate(["info", "--database", original, "--json"]).stdout);
    expect(runRelate(["clone", original, join(dir, "unpacked")]).code).toBe(0);
    expect(runRelate(["clone", join(dir, "unpacked"), join(dir, "repacked.rl")]).code).toBe(0);

    for (const store of [original, join(dir, "unpacked"), join(dir, "repacked.rl")]) {
      expect(count(["--read-only", "--database", store])).toBe(1000);
    }
    const before = statSync(original).size;
    const after = statSync(join(dir, "repacked.rl")).size;
    record("T07 clone sizes", { info, originalBytes: before, repackedBytes: after });
    expect(after).toBeLessThanOrEqual(before);
  });

  it("loads a .rl into memory read-only with --load", () => {
    const store = seededStore();
    expect(count(["--load", store])).toBe(1000);
    const write = runRelate(["--load", store, "--mode", "envelope", "CREATE (:Nope)"]);
    record("T07 write after --load", { code: write.code, output: write.stdout.trim() });
    expect(write.code).not.toBe(0);
  });

  it("leaves a .rl byte-identical after read-only opens", () => {
    const store = seededStore();
    const before = sha256File(store);
    count(["--read-only", "--database", store]);
    Database.open(store, { readOnly: true }).connect().query("MATCH (n:N) RETURN count(n) AS n");
    expect(sha256File(store)).toBe(before);
  });

  it.skipIf(process.env.SPIKE_OFFLINE === "1")("loads a store from a GitHub blob URL", () => {
    const result = runRelate([
      "--load",
      LEGACY_FIXTURE,
      "--mode",
      "envelope",
      "MATCH (n) RETURN count(n) AS nodes",
    ]);
    record("T07 --load from a GitHub blob URL (legacy fixture)", {
      code: result.code,
      stdout: result.stdout.trim().slice(0, 300),
      stderr: result.stderr.trim().slice(0, 300),
    });
  });

  for (const layout of ["directory", ".rl"] as const) {
    for (const signal of ["SIGTERM", "SIGKILL"] as const) {
      it(`releases the ${layout} store lock after the writer gets ${signal}`, async () => {
        const store = join(tempDir(), layout === ".rl" ? "held.rl" : "held");
        const holder = await holdStore(store);
        try {
          const writable = runRelate(["--database", store, "--mode", "envelope", "RETURN 1 AS ok"]);
          const readOnly = runRelate([
            "--read-only",
            "--database",
            store,
            "--mode",
            "envelope",
            "MATCH (h:Holder) RETURN count(h) AS n",
          ]);
          let binding = "opened";
          try {
            Database.open(store);
          } catch (error) {
            const e = error as RelateError;
            binding = `${e.gqlStatus} ${e.stage} ${e.message}`;
          }
          record(`T07 while a writer holds the ${layout} store`, {
            cliWritableExit: writable.code,
            cliReadOnlyExit: readOnly.code,
            nodeBindingOpen: binding,
          });
          expect(writable.code).toBe(5);
          expect(readOnly.code).toBe(layout === "directory" ? 0 : 5);
        } finally {
          holder.kill(signal);
        }
        await new Promise((resolve) => holder.once("exit", resolve));

        const start = performance.now();
        let released = false;
        while (performance.now() - start < 5000) {
          const probe = runRelate([
            "--database",
            store,
            "--mode",
            "envelope",
            "MATCH (h:Holder) RETURN count(h) AS n",
          ]);
          if (probe.code === 0) {
            released = true;
            break;
          }
          await sleep(100);
        }
        record(`T07 lock release after ${signal} (${layout})`, {
          released,
          ms: Math.round(performance.now() - start),
        });
        expect(released).toBe(true);
      });
    }
  }
});
