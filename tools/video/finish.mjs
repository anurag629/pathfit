// P11.T03/T06/T09: everything after the Colab CLI is signed in (D-053). It auditions the voices,
// picks the one Whisper understands best at a natural pace (the author can veto it in
// video/voices.json and rerun), voices both videos, rebuilds their compositions from the measured
// audio, checks them, and renders both, then checks the cut's length.
//
//   pnpm video:finish                 audition, pick, voice, build, check, render
//   pnpm video:finish --skip-audition keep the voice already chosen in video/voices.json
//   pnpm video:finish --skip-voice    build, check and render from the audio already made (after
//                                     re-voicing single lines with tools/video/voice.mjs --lines)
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

const skipVoice = process.argv.includes("--skip-voice");
if (!skipVoice && !process.argv.includes("--skip-audition")) {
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

// Four lines at a time: Colab's free tier can take the VM back mid-pass, and then only the
// batch in flight is lost. Each batch merges into the project's audio/manifest.json.
const BATCH = 4;
const batches = [];
for (const p of skipVoice ? [] : PROJECTS) {
  const ids = json(`${p}/narration.json`).lines.map((l) => l.id);
  for (let i = 0; i < ids.length; i += BATCH) batches.push([p, ids.slice(i, i + BATCH).join(",")]);
}
batches.forEach(([p, ids], i) => {
  const last = i === batches.length - 1;
  run(`voice for ${p}: ${ids}`, "node", [
    "tools/video/voice.mjs",
    "--project",
    p,
    "--lines",
    ids,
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

// P11.T10: no frame may show a key. The OCR is macOS's own; elsewhere, run it on a Mac.
if (process.platform === "darwin") {
  run("key scan of every frame", "node", [
    "tools/video/keyscan.mjs",
    join(PROJECTS[0], "renders", "pathfit-devpost-cut.mp4"),
    join(PROJECTS[1], "renders", "pathfit-walkthrough.mp4"),
  ]);
} else console.log("key scan skipped: tools/video/keyscan.mjs needs macOS");
