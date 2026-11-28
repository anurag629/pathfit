// P11.T04/T05/T09: every capture for both videos, in the one order that keeps their numbers true
// (D-053). The walkthrough's key-free chapters run first on the committed store (Lena is 103rd
// only before Inês's chat), then the Devpost cut's chats, then the explorer on the chat facts.
// The store is saved as data/demo-session.rl, the image is rebuilt so the replay can read it, and
// the replay and the terminal are captured last.
//
//   PATHFIT_PORT=8789 node tools/video/capture-all.mjs [--force]
//
// --force replaces an existing data/demo-session.rl. It calls the provider on the key in .env.

import { spawnSync } from "node:child_process";
import { cpSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..", "..");
const force = process.argv.includes("--force");

function run(what, cmd, args, env = {}) {
  console.log(`\n== ${what}`);
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: "inherit", env: { ...process.env, ...env } });
  if (r.status !== 0) throw new Error(`${what} failed (exit ${r.status})`);
}
function url() {
  const r = spawnSync("docker", ["compose", "port", "pathfit", "8787"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  return `http://${r.stdout.trim()}`;
}
const capture = (what, args, env = {}) =>
  run(what, "pnpm", ["-s", "video:capture", ...args], { PATHFIT_URL: url(), ...env });
const WALK = { PATHFIT_FOOTAGE: "../../video/walkthrough/footage" };

run("reset to the committed store", "node", ["tools/video/reset.mjs"]);
capture("walkthrough, key-free chapters", ["walkthrough", "--grep", "w01|w02|w03|w04"], WALK);
capture("the Devpost cut", ["capture.spec"]);
capture("walkthrough, the explorer on the chat facts", ["walkthrough", "--grep", "w09"], WALK);
for (const clip of ["b1-similarity", "b2-key", "b3-builder", "b4-hiring", "w-find-work"]) {
  for (const ext of ["mp4", "json"]) {
    cpSync(
      join(ROOT, "video/devpost-cut/footage", `${clip}.${ext}`),
      join(ROOT, "video/walkthrough/footage", `${clip}.${ext}`),
    );
  }
}
run("save the session", "node", ["tools/video/save-session.ts", ...(force ? ["--force"] : [])]);
run("rebuild with the session for the replay", "docker", [
  "compose",
  "up",
  "-d",
  "--wait",
  "--build",
]);
capture("walkthrough, the replay", ["walkthrough", "--grep", "w10"], {
  ...WALK,
  PATHFIT_REPLAY_READY: "1",
});
run("terminal output", "node", ["tools/video/terminal.mjs", "video/devpost-cut"]);
cpSync(
  join(ROOT, "video/devpost-cut/terminal.json"),
  join(ROOT, "video/walkthrough/terminal.json"),
);
console.log(
  "\nAll captured. Next: the voice (pnpm video:voice), then node video/build.mjs <project>.",
);
