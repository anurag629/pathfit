#!/usr/bin/env node
// Downloads the pinned embedding model so the app and tests never fetch it at run time.
//
//   node tools/models/fetch.mjs                 fetch into .models/ in the repo
//   node tools/models/fetch.mjs --dest <dir>    fetch somewhere else (Docker uses /models)
//   node tools/models/fetch.mjs --force         download again even if the files are there
//
// Files land at <dest>/<repo>/<file>, which is the layout transformers.js expects for a local
// model path. Every file is checked against the size and SHA-256 in tools/models/pin.json, and
// nothing is written for a file that doesn't match. The URL names an exact revision, so the
// repo changing upstream can't change what we get.
// No dependencies on purpose: CI and Docker can run it before `pnpm install`.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..");
const pin = JSON.parse(readFileSync(join(here, "pin.json"), "utf8"));

const args = process.argv.slice(2);
const destIndex = args.indexOf("--dest");
const dest = resolve(destIndex >= 0 ? args[destIndex + 1] : join(repoRoot, ".models"));
const force = args.includes("--force");

function fail(message) {
  console.error(`fetch-model: ${message}`);
  process.exit(1);
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

async function download(url) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(300_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      lastError = error;
      console.error(`fetch-model: ${url} attempt ${attempt} failed: ${error.message}`);
    }
  }
  fail(`couldn't download ${url}: ${lastError?.message}`);
}

const modelDir = join(dest, pin.repo);
let fetched = 0;
for (const [file, expected] of Object.entries(pin.files)) {
  const target = join(modelDir, file);
  if (!force && existsSync(target) && sha256(readFileSync(target)) === expected.sha256) continue;

  const data = await download(`${pin.base}/${file}`);
  if (data.length !== expected.size) {
    fail(`${file} is ${data.length} bytes, the pin says ${expected.size}. Not writing it.`);
  }
  const actual = sha256(data);
  if (actual !== expected.sha256) {
    fail(`${file} has SHA-256 ${actual}, the pin says ${expected.sha256}. Not writing it.`);
  }
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(`${target}.download`, data);
  renameSync(`${target}.download`, target);
  fetched++;
}

const total = Object.keys(pin.files).length;
console.log(
  `${pin.repo}@${pin.revision.slice(0, 7)}: ${fetched} of ${total} files downloaded, all ${total} verified, in ${modelDir}`,
);
