// P11.T03: makes a video's narration on a Colab GPU with google-colab-cli, then normalizes and
// measures it here (D-053).
//
//   node tools/video/voice.mjs --project video/devpost-cut --audition   every voice in
//        video/voices.json reads the audition lines, into <project>/audio/audition/<voice>/
//   node tools/video/voice.mjs --project video/devpost-cut              the chosen voice reads
//        every line of <project>/narration.json, into <project>/audio/<line>.wav, with
//        <project>/audio/manifest.json giving each line's length
//   ... --lines b3-builder,b4-hiring                                     only those lines
//
// The VM runs tools/video/tts.py as its own process and this polls it, so a dropped connection
// costs one poll. Add --keep to leave the Colab session running for another pass (stop it with
// `colab --auth=adc stop -s pathfit-vo`). The CLI must be signed in through Application Default
// Credentials (see plan/video/script.md). Only the narration text and, for a designed voice, its
// reference clip are sent to Colab.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const ROOT = resolve(import.meta.dirname, "..", "..");
const SESSION = "pathfit-vo";
const { values } = parseArgs({
  options: {
    project: { type: "string" },
    audition: { type: "boolean", default: false },
    keep: { type: "boolean", default: false },
    gpu: { type: "string", default: "T4" },
    // Comma-separated line ids: voice only these and keep the rest of the manifest.
    lines: { type: "string" },
    // How long the VM may take for the whole pass, in seconds.
    timeout: { type: "string", default: "5400" },
  },
});
if (!values.project) throw new Error("give --project, such as video/devpost-cut");
const project = resolve(ROOT, values.project);
const voices = JSON.parse(readFileSync(join(ROOT, "video", "voices.json"), "utf8"));
const narration = JSON.parse(readFileSync(join(project, "narration.json"), "utf8"));
const only = values.lines?.split(",").map((id) => id.trim());
for (const id of only ?? []) {
  if (!narration.lines.some((l) => l.id === id)) throw new Error(`no line ${id} in narration.json`);
}
const toVoice = only ? narration.lines.filter((l) => only.includes(l.id)) : narration.lines;

function run(cmd, args, { quiet = false } = {}) {
  const result = spawnSync(cmd, args, { encoding: "utf8", stdio: quiet ? "pipe" : "inherit" });
  if (result.status !== 0) {
    throw new Error(
      `${cmd} ${args[0] === "--auth=adc" ? args[1] : args[0]} failed (exit ${result.status})`,
    );
  }
  return result.stdout ?? "";
}
const colab = (...args) => run("colab", ["--auth=adc", ...args]);

/** The voices this pass uses, and any local files each needs on the VM. */
function plan() {
  if (values.audition) {
    const lines = narration.lines.filter((l) => voices.auditionLines.includes(l.id));
    return { voices: voices.audition, lines, uploads: [] };
  }
  const chosen = voices.audition.find((v) => v.id === voices.chosen);
  if (!chosen) throw new Error("video/voices.json has no chosen voice yet: run --audition first");
  if (chosen.engine !== "qwen-design") return { voices: [chosen], lines: toVoice, uploads: [] };
  // A designed voice drifts between calls, so every line clones the approved audition clip.
  const ref = join(ROOT, "video", "voice", "ref.wav");
  if (!existsSync(ref)) throw new Error(`${ref} is missing: copy the approved audition clip there`);
  const voice = {
    id: chosen.id,
    engine: "qwen-clone",
    ref_audio: "/content/ref.wav",
    ref_text: voices.refText,
  };
  return { voices: [voice], lines: toVoice, uploads: [[ref, "/content/ref.wav"]] };
}

const pass = plan();
const work = mkdtempSync(join(tmpdir(), "pathfit-vo-"));
const jobFile = join(work, "tts-job.json");
writeFileSync(
  jobFile,
  JSON.stringify({
    voices: pass.voices,
    lines: pass.lines.map(({ id, say }) => ({ id, say })),
    align: true,
  }),
);

// `colab status` exits 0 even for a session that doesn't exist (CLI 0.7.5), so read what it says.
const status = spawnSync("colab", ["--auth=adc", "status", "-s", SESSION], { encoding: "utf8" });
const said = `${status.stdout}${status.stderr}`;
if (status.status !== 0 || /not found|No active sessions/i.test(said)) {
  colab("new", "-s", SESSION, "--gpu", values.gpu);
}
// The Colab CLI can hang after its websocket drops, so every call here has a deadline.
const call = (args, input) =>
  spawnSync("colab", ["--auth=adc", ...args], { input, encoding: "utf8", timeout: 150_000 });
/** Copies a file off the VM through the file API; false if it isn't there (yet). */
function fetchFile(remote, local) {
  rmSync(local, { force: true });
  return call(["download", "-s", SESSION, remote, local]).status === 0 && existsSync(local);
}

// tts.py runs as its own process on the VM. Only starting it uses the kernel; the polls read its
// log and exit file through the file API. A long `colab exec` holds one kernel websocket for the
// whole pass, and Colab drops those ("Connection was lost"). Starting a pass stops any earlier
// one still running.
const START = `
import os, signal, subprocess, sys
try:
    os.killpg(int(open("/content/tts.pid").read()), signal.SIGTERM)
except Exception:
    pass
p = subprocess.Popen(["bash", "-c", f"{sys.executable} -u /content/tts.py > /content/tts.log 2>&1; echo $? > /content/tts.exit"], start_new_session=True)
open("/content/tts.pid", "w").write(str(p.pid))
print("started", p.pid)
`;
// Download progress bars only fill the terminal.
const noise = /B\/s\]|it\/s\]|^\s*$/;

try {
  colab("upload", "-s", SESSION, jobFile, "/content/tts-job.json");
  colab("upload", "-s", SESSION, join(ROOT, "tools", "video", "tts.py"), "/content/tts.py");
  for (const [local, remote] of pass.uploads) colab("upload", "-s", SESSION, local, remote);
  for (const old of ["/content/tts-out.zip", "/content/tts.exit", "/content/tts.log"]) {
    call(["rm", "-s", SESSION, old]);
  }
  let started = false;
  for (let i = 0; i < 3 && !started; i++) {
    // A kernel whose websocket dropped can stay wedged; a restart clears it.
    if (i > 0) call(["restart-kernel", "-s", SESSION]);
    started = /started/.test(call(["exec", "-s", SESSION, "--timeout", "60"], START).stdout ?? "");
  }
  if (!started) throw new Error("tts.py didn't start on the VM");

  const deadline = Date.now() + Number(values.timeout) * 1000;
  const logFile = join(work, "tts.log");
  const exitFile = join(work, "tts.exit");
  let shown = 0;
  let misses = 0;
  let log = "";
  let state = "running";
  while (state === "running") {
    if (Date.now() > deadline) throw new Error(`the VM took over ${values.timeout} s`);
    await new Promise((wake) => setTimeout(wake, 20_000));
    // The exit file first: once it exists, the log is complete.
    const finished = fetchFile("/content/tts.exit", exitFile);
    if (!fetchFile("/content/tts.log", logFile)) {
      if (++misses > 15) throw new Error("lost the VM: its log can't be read");
      continue;
    }
    misses = 0;
    log = readFileSync(logFile, "utf8");
    for (const line of log.slice(shown).split(/[\r\n]+/)) if (!noise.test(line)) console.log(line);
    shown = log.length;
    if (finished) state = readFileSync(exitFile, "utf8").trim();
  }
  if (state !== "0")
    throw new Error(`tts.py failed on the VM (exit ${state}):\n${log.slice(-3000)}`);
  colab("download", "-s", SESSION, "/content/tts-out.zip", join(work, "tts-out.zip"));
} finally {
  // Colab may already have taken the VM back; that mustn't hide what went wrong above.
  if (!values.keep) call(["stop", "-s", SESSION]);
}

const raw = join(work, "out");
run("unzip", ["-q", "-o", join(work, "tts-out.zip"), "-d", raw], { quiet: true });
const made = JSON.parse(readFileSync(join(raw, "manifest.json"), "utf8"));

/** Same loudness for every line (-16 LUFS, speech), 48 kHz mono, and its length in seconds. */
function finish(from, to) {
  run(
    "ffmpeg",
    [
      "-y",
      "-v",
      "error",
      "-i",
      from,
      "-af",
      "loudnorm=I=-16:TP=-1.5:LRA=11",
      "-ar",
      "48000",
      "-ac",
      "1",
      to,
    ],
    { quiet: true },
  );
  const out = run(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", to],
    { quiet: true },
  );
  return Math.round(Number(out.trim()) * 1000) / 1000;
}

const audio = join(project, "audio");
const lines = [];

/** Word error rate of what Whisper heard against what the voice was asked to say. */
function wer(said, heard) {
  const norm = (t) =>
    t
      .toLowerCase()
      .replace(/[^a-z0-9' ]+/g, " ")
      .split(/\s+/)
      .filter(Boolean);
  const a = norm(said);
  const b = norm(heard);
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + same);
    }
  }
  return d[a.length][b.length] / Math.max(1, a.length);
}

if (values.audition) {
  for (const { voice, line, words } of made.made) {
    const dir = join(audio, "audition", voice);
    mkdirSync(dir, { recursive: true });
    const seconds = finish(join(raw, voice, `${line}.wav`), join(dir, `${line}.wav`));
    const said = narration.lines.find((l) => l.id === line)?.say ?? "";
    const heard = (words ?? []).map((w) => w.w).join(" ");
    const wps = said.split(/\s+/).length / seconds;
    lines.push({ voice, line, seconds, wps, wer: wer(said, heard) });
  }
  // The pick: the fewest words misheard, at a pace between 2.1 and 3.0 words a second.
  const byVoice = {};
  for (const l of lines) {
    byVoice[l.voice] ??= [];
    byVoice[l.voice].push(l);
  }
  const scores = Object.entries(byVoice).map(([voice, ls]) => ({
    voice,
    wer: ls.reduce((s, l) => s + l.wer, 0) / ls.length,
    wps: ls.reduce((s, l) => s + l.wps, 0) / ls.length,
  }));
  const paced = scores.filter((sc) => sc.wps >= 2.1 && sc.wps <= 3.0);
  const best = [...(paced.length > 0 ? paced : scores)].sort((x, y) => x.wer - y.wer)[0];
  for (const sc of scores) {
    console.log(
      `${sc.voice}: ${(sc.wer * 100).toFixed(1)}% misheard, ${sc.wps.toFixed(2)} words/s`,
    );
  }
  console.log(`picked: ${best?.voice}`);
  writeFileSync(
    join(audio, "audition", "scores.json"),
    `${JSON.stringify({ scores, picked: best?.voice }, null, 2)}\n`,
  );
} else {
  mkdirSync(audio, { recursive: true });
  for (const { voice, line, words, tries } of made.made) {
    const seconds = finish(join(raw, voice, `${line}.wav`), join(audio, `${line}.wav`));
    lines.push({ line, seconds, tries, words: words ?? [] });
  }
  // With --lines, the other lines keep what the last full pass measured, in narration order.
  const old = join(audio, "manifest.json");
  const before = only && existsSync(old) ? JSON.parse(readFileSync(old, "utf8")).lines : [];
  const all = narration.lines
    .map((n) => lines.find((l) => l.line === n.id) ?? before.find((l) => l.line === n.id))
    .filter(Boolean);
  const manifest = {
    ...made,
    made: undefined,
    lines: all,
    total: all.reduce((s, l) => s + l.seconds, 0),
  };
  writeFileSync(join(audio, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
}
// The audition keeps the VM's raw manifest (every voice's words); a voice pass's is already in
// audio/manifest.json.
if (values.audition)
  copyFileSync(join(raw, "manifest.json"), join(audio, "audition", "colab.json"));
rmSync(work, { recursive: true, force: true });
for (const l of lines) {
  console.log(`${l.voice ? `${l.voice}/` : ""}${l.line}: ${l.seconds.toFixed(1)} s`);
}
