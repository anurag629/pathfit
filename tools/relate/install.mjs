#!/usr/bin/env node
// Installs the pinned Relate CLI for this machine and proves it's the real thing.
//
//   node tools/relate/install.mjs                 install to .bin/relate in the repo
//   node tools/relate/install.mjs --dest <path>   install somewhere else (Docker uses /usr/local/bin/relate)
//   node tools/relate/install.mjs --force         download again even if a matching binary is there
//
// Checks, in order, and installs nothing if any fails:
//   1. the downloaded binary's SHA-256 equals the hash pinned in tools/relate/pin.json
//   2. when ssh-keygen is available: the release's SHA256SUMS carries a valid signature from the
//      pinned Relate release key, names the pinned version, and lists the same hash
//   3. the installed binary reports the pinned version
//
// Relate's own install.sh always installs the newest release, so we pin and verify ourselves.
// No dependencies on purpose: CI and Docker run it before `pnpm install`.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..");
const pin = JSON.parse(readFileSync(join(here, "pin.json"), "utf8"));

const args = process.argv.slice(2);
const destIndex = args.indexOf("--dest");
const dest = resolve(destIndex >= 0 ? args[destIndex + 1] : join(repoRoot, ".bin", "relate"));
const force = args.includes("--force");

function fail(message) {
  console.error(`install-relate: ${message}`);
  process.exit(1);
}

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

async function download(url) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      lastError = error;
      console.error(`install-relate: ${url} attempt ${attempt} failed: ${error.message}`);
    }
  }
  fail(`couldn't download ${url}: ${lastError?.message}`);
}

function hasSshKeygen() {
  return spawnSync("sh", ["-c", "command -v ssh-keygen"], { stdio: "ignore" }).status === 0;
}

function verifySignedSums(asset, sums, signature) {
  const dir = mkdtempSync(join(tmpdir(), "relate-sums-"));
  try {
    writeFileSync(join(dir, "SHA256SUMS.sig"), signature);
    writeFileSync(join(dir, "allowed_signers"), `${pin.signer} ${pin.signingKey}\n`);
    const result = spawnSync(
      "ssh-keygen",
      [
        "-Y",
        "verify",
        "-f",
        join(dir, "allowed_signers"),
        "-I",
        pin.signer,
        "-n",
        pin.signer,
        "-s",
        join(dir, "SHA256SUMS.sig"),
      ],
      { input: sums, encoding: "utf8" },
    );
    if (result.status !== 0) fail(`SHA256SUMS signature check failed: ${result.stderr.trim()}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const text = sums.toString("utf8");
  const header = text.split("\n")[0];
  if (header !== `# relate-release-version: v${pin.version}`) {
    fail(`SHA256SUMS is for "${header}", not v${pin.version}`);
  }
  const line = text.split("\n").find((l) => l.trim().endsWith(`  ${asset.file}`));
  const listed = line?.split(/\s+/)[0];
  if (listed !== asset.sha256) {
    fail(
      `signed SHA256SUMS lists ${listed ?? "nothing"} for ${asset.file}, pin says ${asset.sha256}`,
    );
  }
}

const platformKey = `${process.platform}-${process.arch}`;
const asset = pin.assets[platformKey];
if (!asset) {
  fail(`no Relate CLI build is pinned for ${platformKey}. Use the Docker setup instead.`);
}

if (!force && existsSync(dest) && sha256(readFileSync(dest)) === asset.sha256) {
  console.log(`Relate ${pin.version} already installed at ${dest}`);
  process.exit(0);
}

const binary = await download(`${pin.releaseBase}/${asset.file}`);
const actual = sha256(binary);
if (actual !== asset.sha256) {
  fail(`${asset.file} has SHA-256 ${actual}, but the pin says ${asset.sha256}. Not installing.`);
}

if (hasSshKeygen()) {
  const sums = await download(`${pin.releaseBase}/SHA256SUMS`);
  const signature = await download(`${pin.releaseBase}/SHA256SUMS.sig`);
  verifySignedSums(asset, sums, signature);
  console.log("Signature on SHA256SUMS verified with the pinned Relate release key.");
} else {
  console.log("ssh-keygen not found: signature not checked, pinned SHA-256 matched.");
}

mkdirSync(dirname(dest), { recursive: true });
const staging = `${dest}.download`;
writeFileSync(staging, binary);
chmodSync(staging, 0o755);
renameSync(staging, dest);

const version = spawnSync(dest, ["--version", "--json"], {
  encoding: "utf8",
  env: { ...process.env, DO_NOT_TRACK: "1" },
});
if (version.status !== 0) {
  fail(`installed binary didn't run: ${version.stderr.trim() || version.error?.message}`);
}
const reported = JSON.parse(version.stdout).version;
if (reported !== pin.version) fail(`installed binary reports ${reported}, expected ${pin.version}`);
console.log(`Installed Relate ${reported} (${platformKey}) at ${dest}`);
