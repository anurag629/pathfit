#!/usr/bin/env node
// Points git at the repo's hooks in tools/plan/hooks. It runs from the root `prepare` script, so
// `pnpm install` installs the hooks. Outside a git work tree (Docker builds, tarballs) it does nothing.

import { execFileSync } from "node:child_process";

function git(...args) {
  return execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
}

let inWorkTree = false;
try {
  inWorkTree = git("rev-parse", "--is-inside-work-tree") === "true";
} catch {
  // git isn't installed, or this isn't a repository
}

if (inWorkTree) {
  git("config", "core.hooksPath", "tools/plan/hooks");
  console.log("Git hooks installed from tools/plan/hooks.");
}
