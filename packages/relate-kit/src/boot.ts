// P03.T03: the boot sequence. The committed seed (data/pathfit.rl) is never opened for writing:
// on first boot it's cloned into a directory store (D-007), which is what the app writes to.
import { createHash } from "node:crypto";
import { createReadStream, existsSync, readdirSync, renameSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { cliVersion, relateBin, runRelate } from "./cli.ts";
import { applyDdl, type DdlReport } from "./ddl.ts";
import { defaultLogger, type Logger } from "./log.ts";
import { openStore, type Store, type StoreOptions } from "./store.ts";

export interface BootOptions extends StoreOptions {
  /** The committed seed store, a `.rl` file. Missing or undefined: start an empty store. */
  seed?: string | undefined;
  /** The runtime directory store the app writes to. */
  store: string;
  /** Schema statements, each with IF NOT EXISTS. */
  ddl?: string[];
  schemaVersion?: number;
  relateBin?: string;
}

export interface BootReport {
  cloned: boolean;
  seedSha256: string | null;
  /** True when the runtime store was cloned from a different seed than the committed one. */
  seedChanged: boolean;
  removedTempDirs: string[];
  ddl: DdlReport;
  ms: number;
}

const bindingVersion: string = createRequire(import.meta.url)(
  "@relate/relate/package.json",
).version;

export function sha256File(path: string): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const hash = createHash("sha256");
    createReadStream(path)
      .on("data", (chunk) => hash.update(chunk))
      .on("error", reject)
      .on("end", () => resolvePromise(hash.digest("hex")));
  });
}

/** Deletes `<store>.tmp-*` directories a crash during an earlier clone left behind. */
function removeTempDirs(storePath: string): string[] {
  const parent = dirname(storePath);
  if (!existsSync(parent)) return [];
  const prefix = `${basename(storePath)}.tmp-`;
  const removed: string[] = [];
  for (const entry of readdirSync(parent)) {
    if (entry.startsWith(prefix)) {
      rmSync(join(parent, entry), { recursive: true, force: true });
      removed.push(entry);
    }
  }
  return removed;
}

export async function bootStore(
  options: BootOptions,
): Promise<{ store: Store; report: BootReport }> {
  const started = performance.now();
  const log: Logger = options.log ?? defaultLogger;
  const storePath = resolve(options.store);
  const seed = options.seed ? resolve(options.seed) : undefined;
  const hasSeed = seed !== undefined && existsSync(seed);
  if (seed && !hasSeed) log.warn("seed store not found, starting an empty store", { seed });

  const removedTempDirs = removeTempDirs(storePath);
  if (removedTempDirs.length > 0) log.warn("removed an unfinished clone", { removedTempDirs });

  let cloned = false;
  if (!existsSync(storePath) && hasSeed) {
    // Clone into a temp directory and rename, so an existing store is always a complete one.
    const temp = `${storePath}.tmp-${process.pid}-${Date.now()}`;
    const bin = options.relateBin ?? relateBin();
    const result = runRelate(["clone", seed, temp], bin);
    if (result.code !== 0) {
      rmSync(temp, { recursive: true, force: true });
      throw new Error(
        `relate clone failed (exit ${result.code}): ${result.stderr || result.stdout}`,
      );
    }
    renameSync(temp, storePath);
    cloned = true;
    log.info("cloned the seed store", { seed, store: storePath });
  }

  const seedSha256 = hasSeed ? await sha256File(seed) : null;
  const store = openStore(storePath, options);
  const ddl = await applyDdl(store, options.ddl ?? []);

  const now = new Date().toISOString();
  const meta = await store.write(async (tx) => {
    const result = await tx.run(
      `MERGE (m:Meta {key: 'store'})
       ON CREATE SET m.created_at = $now, m.seed_sha256 = $seed
       SET m.booted_at = $now, m.schema_version = $schemaVersion,
           m.binding_version = $binding, m.cli_version = $cli
       RETURN m.seed_sha256 AS seed`,
      {
        now,
        seed: seedSha256,
        schemaVersion: options.schemaVersion ?? 0,
        binding: bindingVersion,
        cli: cliVersion(options.relateBin ?? relateBin()) ?? null,
      },
    );
    return result.single();
  });
  const seedChanged = seedSha256 !== null && meta.seed !== null && meta.seed !== seedSha256;
  if (seedChanged) {
    log.warn(
      "the committed seed changed since this store was created; keeping your data. To start over from the new seed, remove the store (docker compose down -v)",
      { store: storePath },
    );
  }

  return {
    store,
    report: {
      cloned,
      seedSha256,
      seedChanged,
      removedTempDirs,
      ddl,
      ms: Math.round(performance.now() - started),
    },
  };
}

export { bindingVersion };
