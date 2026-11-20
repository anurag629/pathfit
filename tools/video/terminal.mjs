// P11 (D-053): captures the real output the video's terminal scene plays back, so no line of it
// is written by hand. It runs `docker compose up` from a fresh volume until the server listens,
// then the README's one-line Relate query on the committed file, and writes
// <project>/terminal.json.
//
//   node tools/video/terminal.mjs video/devpost-cut
//
// It resets the Docker volume, so run `pnpm video:save` first if the capture run's store matters.
// Compose's own progress lines ("Creating", "Starting") and the CLI's trailing timing lines are left
// out; everything else is verbatim.
import { spawn, spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { relateBin } from "../../packages/relate-kit/src/cli.ts";

const ROOT = resolve(import.meta.dirname, "..", "..");
const project = resolve(process.argv[2] ?? "");
const QUERY = "MATCH (n) RETURN labels(n)[0] AS label, count(*) AS n";
// ANSI escapes (ESC [ ... letter) and carriage returns, which compose prints to a terminal.
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;?]*[A-Za-z]`, "g");
const strip = (s) => s.replace(ANSI, "").replace(/\r/g, "");

spawnSync("docker", ["compose", "down", "-v"], { cwd: ROOT, stdio: "ignore" });

const boot = await new Promise((done, fail) => {
  const lines = [];
  const up = spawn("docker", ["compose", "up", "--no-color"], { cwd: ROOT, env: process.env });
  const timer = setTimeout(() => {
    up.kill("SIGINT");
    fail(new Error("the server didn't listen within 120 s"));
  }, 120_000);
  const take = (chunk) => {
    for (const raw of strip(chunk.toString()).split("\n")) {
      const line = raw.trimEnd();
      if (!line.trim() || /\b(Creating|Starting|Recreate|Waiting)\b/.test(line)) continue;
      lines.push(line);
      if (line.includes('"msg":"listening"')) {
        clearTimeout(timer);
        up.kill("SIGINT");
        done(lines);
      }
    }
  };
  up.stdout.on("data", take);
  up.stderr.on("data", take);
});
spawnSync("docker", ["compose", "stop"], { cwd: ROOT, stdio: "ignore" });

const relate = spawnSync(relateBin(), ["--read-only", "-d", "data/pathfit.rl", QUERY], {
  cwd: ROOT,
  encoding: "utf8",
  env: { ...process.env, DO_NOT_TRACK: "1" },
});
if (relate.status !== 0) throw new Error(`relate failed: ${relate.stderr}`);

function rowsEnd(text) {
  const lines = text.trimEnd().split("\n");
  const cut = lines.findIndex((l) => /^(timings|planCache):/.test(l));
  return cut < 0 ? lines.length : cut;
}

const out = {
  note: "Real output, captured by tools/video/terminal.mjs. Compose's progress lines and the Relate CLI's timing and plan-cache lines are left out.",
  captured: new Date().toISOString().slice(0, 10),
  commands: [
    { cmd: "docker compose up", lines: boot, pace: 0.14 },
    {
      cmd: `relate --read-only -d data/pathfit.rl "${QUERY}"`,
      // The rows, without the CLI's trailing "timings:" and "planCache:" sections.
      lines: strip(relate.stdout)
        .trimEnd()
        .split("\n")
        .slice(0, rowsEnd(strip(relate.stdout))),
      pace: 0.04,
    },
  ],
};
writeFileSync(join(project, "terminal.json"), `${JSON.stringify(out, null, 2)}\n`);
console.log(`${boot.length} boot lines, ${out.commands[1].lines.length} query lines`);
