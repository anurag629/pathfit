// Writes golden.json: the darwin vectors every other platform is compared against (P02.AC3).
// Run once on the Mac after fetching the model:
//
//   node tools/spike/embed/make-golden.ts
//
// Values are rounded to 7 decimals, far below the 1e-3 drift budget, to keep the file small.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { DTYPE, loadEmbedder, MODEL_ID, MODEL_REVISION, modelsDir } from "@pathfit/embed";
import { PLATFORM } from "../common.ts";
import { GOLDEN_TEXTS } from "./texts.ts";

const dir = modelsDir();
if (!dir) throw new Error("Model not found. Run: node tools/models/fetch.mjs");

const round = (x: number) => Math.round(x * 1e7) / 1e7;
const embedder = await loadEmbedder(dir);
const vectors = (await embedder.embed(GOLDEN_TEXTS)).map((v) => Array.from(v, round));

const golden = {
  model: MODEL_ID,
  revision: MODEL_REVISION,
  dtype: DTYPE,
  platform: PLATFORM,
  texts: GOLDEN_TEXTS,
  vectors,
};
const target = join(import.meta.dirname, "golden.json");
writeFileSync(target, `${JSON.stringify(golden)}\n`);
console.log(`Wrote ${GOLDEN_TEXTS.length} golden vectors to ${target}`);
