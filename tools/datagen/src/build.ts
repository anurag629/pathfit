// P04.T06, T07: build the store. Generates the dataset, writes it into a directory store through
// relate-kit, embeds builders, jobs and skills, checkpoints, and clones it to the compact
// committed file (D-007).
//
//   node tools/datagen/src/build.ts                      the committed size, replacing data/pathfit.rl
//   node tools/datagen/src/build.ts --size v0            another size, replacing data/pathfit.rl
//   node tools/datagen/src/build.ts --size v0 --no-clone build data/build/pathfit only
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DDL, SCHEMA_VERSION } from "@pathfit/core";
import { forStore, loadEmbedder, modelsDir } from "@pathfit/embed";
import {
  applyDdl,
  num,
  openReadOnly,
  openStore,
  runRelate,
  type Store,
  sha256File,
} from "@pathfit/relate-kit";
import { generate, SIZES } from "./generate/index.ts";
import { type Dataset, KEY_PROP } from "./generate/model.ts";
import { BUILD, COMMITTED_STORE, DATA } from "./paths.ts";

const NODE_BATCH = 500;
const REL_BATCH = 2000;
const EMBED_BATCH = 32;
export const MAX_BYTES = 25 * 1024 * 1024;

export interface BuildResult {
  dataset: Dataset;
  dir: string;
  counts: { labels: Record<string, number>; types: Record<string, number> };
  ms: number;
}

const log = (message: string) => console.log(`[datagen] ${message}`);

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = out.get(k) ?? [];
    list.push(item);
    out.set(k, list);
  }
  return out;
}

async function writeDataset(store: Store, data: Dataset): Promise<void> {
  for (const [label, nodes] of groupBy(data.nodes, (n) => n.label)) {
    for (let i = 0; i < nodes.length; i += NODE_BATCH) {
      const batch = nodes.slice(i, i + NODE_BATCH);
      if (label === "City") {
        const rows = batch.map(({ props }) => {
          const { lat, lon, ...rest } = props;
          return { props: rest, lat: Number(lat), lon: Number(lon) };
        });
        await store.write((tx) =>
          tx.run(
            "UNWIND $rows AS r CREATE (n:City) SET n = r.props, n.location = point({latitude: r.lat, longitude: r.lon})",
            { rows },
          ),
        );
      } else {
        const rows = batch.map((n) => n.props);
        await store.write((tx) =>
          tx.run(`UNWIND $rows AS r CREATE (n:${label}) SET n = r`, { rows }),
        );
      }
    }
  }
  const groups = groupBy(data.rels, (r) => `${r.type}|${r.from.label}|${r.to.label}`);
  for (const [group, rels] of groups) {
    const [type, fromLabel, toLabel] = group.split("|") as [string, string, string];
    const fromKey = KEY_PROP[fromLabel];
    const toKey = KEY_PROP[toLabel];
    for (let i = 0; i < rels.length; i += REL_BATCH) {
      const rows = rels
        .slice(i, i + REL_BATCH)
        .map((r) => ({ a: r.from.key, b: r.to.key, p: r.props }));
      await store.write((tx) =>
        tx.run(
          `UNWIND $rows AS r MATCH (a:${fromLabel} {${fromKey}: r.a}) MATCH (b:${toLabel} {${toKey}: r.b}) CREATE (a)-[x:${type}]->(b) SET x = r.p`,
          { rows },
        ),
      );
    }
  }
}

async function writeEmbeddings(store: Store, data: Dataset): Promise<number> {
  const dir = modelsDir();
  if (!dir)
    throw new Error("The embedding model isn't installed. Run: node tools/models/fetch.mjs");
  const embedder = await loadEmbedder(dir);
  let written = 0;
  for (const [label, items] of groupBy(data.embed, (e) => e.label)) {
    const key = KEY_PROP[label];
    for (let i = 0; i < items.length; i += EMBED_BATCH) {
      const batch = items.slice(i, i + EMBED_BATCH);
      const vectors = await embedder.embed(batch.map((e) => e.text));
      const rows = batch.map((e, j) => ({ k: e.key, e: forStore(vectors[j] as Float32Array) }));
      await store.write((tx) =>
        tx.run(`UNWIND $rows AS r MATCH (n:${label} {${key}: r.k}) SET n.embedding = r.e`, {
          rows,
        }),
      );
      written += rows.length;
    }
  }
  return written;
}

export async function countStore(store: Store): Promise<BuildResult["counts"]> {
  const labels = await store.read(
    "MATCH (n) UNWIND labels(n) AS label RETURN label, count(*) AS n",
  );
  const types = await store.read("MATCH ()-[r]->() RETURN type(r) AS type, count(*) AS n");
  const sorted = (rows: Record<string, unknown>[], k: string) =>
    Object.fromEntries(
      rows
        .map((r) => [String(r[k]), num(r.n)])
        .sort(([a], [b]) => String(a).localeCompare(String(b))),
    );
  return { labels: sorted(labels.rows, "label"), types: sorted(types.rows, "type") };
}

/** Generates and writes a store into `dir` (replacing it). The store stays open in this process. */
export async function buildInto(size: string, dir: string): Promise<BuildResult> {
  const started = performance.now();
  const sizes = SIZES[size];
  if (!sizes) throw new Error(`unknown size ${size}; use one of ${Object.keys(SIZES).join(", ")}`);
  const dataset = generate({ version: size, ...sizes });
  log(`generated ${dataset.nodes.length} nodes, ${dataset.rels.length} relationships`);
  rmSync(dir, { recursive: true, force: true });
  const store = openStore(dir);
  await applyDdl(store, DDL);
  await writeDataset(store, dataset);
  const embedded = await writeEmbeddings(store, dataset);
  log(`embedded ${embedded} texts`);
  const counts = await countStore(store);
  await store.close();
  return { dataset, dir, counts, ms: Math.round(performance.now() - started) };
}

function committedSize(): string {
  const manifest = join(DATA, "pathfit.json");
  if (!existsSync(manifest)) return "v1";
  return (JSON.parse(readFileSync(manifest, "utf8")) as { version?: string }).version ?? "v1";
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  // With no --size, rebuild the size that's committed (the README's pnpm data:build).
  const at = args.indexOf("--size");
  const size = at >= 0 ? (args[at + 1] ?? "") : committedSize();
  const clone = !args.includes("--no-clone");
  const dir = join(BUILD, "pathfit");
  const result = await buildInto(size, dir);
  log(`built ${dir} in ${result.ms} ms`);
  if (!clone) return;

  // relate clone picks the layout from the extension, so the temp name must end in .rl too.
  const temp = COMMITTED_STORE.replace(/\.rl$/, ".building.rl");
  rmSync(temp, { force: true });
  const cloned = runRelate(["clone", dir, temp]);
  if (cloned.code !== 0) throw new Error(`relate clone failed: ${cloned.stderr || cloned.stdout}`);
  const bytes = statSync(temp).size;
  if (bytes > MAX_BYTES) {
    rmSync(temp, { force: true });
    throw new Error(`the store is ${(bytes / 1048576).toFixed(1)} MB, over the 25 MB limit`);
  }
  if (existsSync(COMMITTED_STORE)) rmSync(COMMITTED_STORE);
  renameSync(temp, COMMITTED_STORE);

  const check = await countStore(openReadOnly(COMMITTED_STORE));
  if (JSON.stringify(check) !== JSON.stringify(result.counts)) {
    throw new Error("the cloned store's counts differ from the build's");
  }
  const manifest = {
    version: size,
    seed: result.dataset.seed,
    as_of: result.dataset.asOf,
    schema_version: SCHEMA_VERSION,
    bytes,
    sha256: await sha256File(COMMITTED_STORE),
    counts: result.counts,
    cohorts: result.dataset.cohorts,
  };
  writeFileSync(join(DATA, "pathfit.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  log(`wrote ${COMMITTED_STORE}: ${(bytes / 1048576).toFixed(2)} MB, manifest data/pathfit.json`);
}

if (import.meta.main) {
  await main();
}
