// P11.T03/T06/T09: everything after the Colab CLI is signed in (D-053). It auditions the voices,
// picks the one Whisper understands best at a natural pace (the author can veto it in
// video/voices.json and rerun), voices both videos, rebuilds their compositions from the measured
// audio, checks them, and renders both, then checks the cut's length.
//
//   pnpm video:finish                 audition, pick, voice, build, check, render
//   pnpm video:finish --skip-audition keep the voice already chosen in video/voices.json
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..", "..");
// The CLI version the projects pin in their package.json.
const HF = ["--yes", "hyperframes@0.8.119"];
const PROJECTS = ["video/devpost-cut", "video/walkthrough"];

function run(what, cmd, args, cwd = ROOT) {
  console.log(`\n== ${what}`);
  const r = spawnSync(cmd, args, { cwd, stdio: "inherit" });
  if (r.status !== 0) throw new Error(`${what} failed (exit ${r.status})`);
}
const json = (f) => JSON.parse(readFileSync(join(ROOT, f), "utf8"));

if (!process.argv.includes("--skip-audition")) {
  run("audition", "node", [
    "tools/video/voice.mjs",
    "--project",
    PROJECTS[0],
    "--audition",
    "--keep",
  ]);
  const { picked } = json(`${PROJECTS[0]}/audio/audition/scores.json`);
  const voices = json("video/voices.json");
  voices.chosen = picked;
  const engine = voices.audition.find((v) => v.id === picked)?.engine;
  if (engine === "qwen-design") {
    // A designed voice is kept steady by cloning its own audition clip for every line.
    const line = voices.auditionLines[0];
    mkdirSync(join(ROOT, "video", "voice"), { recursive: true });
    copyFileSync(
      join(ROOT, PROJECTS[0], "audio", "audition", picked, `${line}.wav`),
      join(ROOT, "video", "voice", "ref.wav"),
    );
    voices.refText = json(`${PROJECTS[0]}/narration.json`).lines.find((l) => l.id === line).say;
  }
  writeFileSync(join(ROOT, "video", "voices.json"), `${JSON.stringify(voices, null, 2)}\n`);
  console.log(`voice: ${picked}`);
}

PROJECTS.forEach((p, i) => {
  const last = i === PROJECTS.length - 1;
  run(`voice for ${p}`, "node", [
    "tools/video/voice.mjs",
    "--project",
    p,
    ...(last ? [] : ["--keep"]),
  ]);
});

for (const p of PROJECTS) {
  run(`build ${p}`, "node", ["video/build.mjs", p]);
  run(`check ${p}`, "npx", [...HF, "lint"], join(ROOT, p));
  const name = p.split("/").pop();
  run(
    `render ${p}`,
    "npx",
    [...HF, "render", "-o", `renders/pathfit-${name}.mp4`, "--video-frame-format", "png"],
    join(ROOT, p),
  );
}

const length = (f) =>
  Number(
    spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], {
      encoding: "utf8",
    }).stdout.trim(),
  );
const cut = length(join(ROOT, PROJECTS[0], "renders", "pathfit-devpost-cut.mp4"));
const walk = length(join(ROOT, PROJECTS[1], "renders", "pathfit-walkthrough.mp4"));
console.log(
  `\nDevpost cut: ${cut.toFixed(1)} s (limit 120). Walkthrough: ${(walk / 60).toFixed(1)} min.`,
);
if (cut > 120) throw new Error("the Devpost cut is over 2:00: tighten edit.json and render again");
