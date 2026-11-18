// P04.AC1 and T10: build the committed store's size twice and compare counts and golden results,
// then check that the committed data/pathfit.rl is what the generator produces today.
//
//   node tools/datagen/src/check.ts
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { openReadOnly, openStore } from "@pathfit/relate-kit";
import { buildInto, countStore } from "./build.ts";
import { runGolden } from "./golden/golden.ts";
import { BUILD, COMMITTED_STORE, DATA } from "./paths.ts";

const manifest = JSON.parse(readFileSync(join(DATA, "pathfit.json"), "utf8"));
const size: string = manifest.version;
const failures: string[] = [];

const runs = [];
for (const name of ["check-a", "check-b"]) {
  const result = await buildInto(size, join(BUILD, name));
  runs.push({
    counts: result.counts,
    golden: await runGolden(openStore(result.dir)),
    ms: result.ms,
  });
}
const [a, b] = runs as [(typeof runs)[number], (typeof runs)[number]];
if (JSON.stringify(a.counts) !== JSON.stringify(b.counts))
  failures.push("two builds have different counts");
if (JSON.stringify(a.golden) !== JSON.stringify(b.golden))
  failures.push("two builds have different golden results");

const committed = await countStore(openReadOnly(COMMITTED_STORE));
if (JSON.stringify(committed) !== JSON.stringify(a.counts)) {
  failures.push(
    `data/pathfit.rl doesn't match a fresh ${size} build: run pnpm data:build --size ${size}`,
  );
}
if (manifest.bytes > 25 * 1024 * 1024) failures.push("data/pathfit.rl is over 25 MB");

console.log(
  `[datagen] check ${size}: builds in ${a.ms} and ${b.ms} ms, golden ${JSON.stringify(a.golden)}`,
);
for (const name of ["check-a", "check-b"])
  rmSync(join(BUILD, name), { recursive: true, force: true });
if (failures.length > 0) {
  console.error(`[datagen] check failed:\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log("[datagen] check passed: deterministic, and the committed store is current");
