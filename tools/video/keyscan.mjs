// P11.T10: no frame of a rendered video may show an API key (P11.AC5). This reads the text of the
// video's frames, two a second, with macOS's own OCR (tools/video/ocr.swift), and looks for
// anything shaped like an OpenAI, Gemini or OpenRouter key, and for the start of each key in
// .env. It prints counts and the times of any hit, never the text of a hit or a key.
//
//   node tools/video/keyscan.mjs video/devpost-cut/renders/pathfit-devpost-cut.mp4 [more.mp4]
//
// The Settings frames are also checked by eye; this is the check that covers every frame.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..", "..");
const FPS = 2;
// Key shapes, generous on purpose: a hit is reviewed, a miss is a leak.
const SHAPES = [/sk-[A-Za-z0-9_-]{12,}/, /sk-or-v\d-[A-Za-z0-9]{8,}/, /AIza[0-9A-Za-z_-]{12,}/];

/** The first 12 characters of each key in .env. Kept in memory only. */
function envKeys() {
  const file = join(ROOT, ".env");
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .map((l) => l.match(/^\s*[A-Z0-9_]*KEY\s*=\s*["']?([^"'\s#]+)/)?.[1])
    .filter((v) => v && v.length >= 12)
    .map((v) => v.slice(0, 12));
}

const keys = envKeys();
let failed = false;
for (const video of process.argv.slice(2)) {
  const frames = mkdtempSync(join(tmpdir(), "pathfit-keyscan-"));
  const ff = spawnSync(
    "ffmpeg",
    ["-v", "error", "-i", video, "-vf", `fps=${FPS}`, join(frames, "f%05d.png")],
    { stdio: "inherit" },
  );
  if (ff.status !== 0) throw new Error(`ffmpeg couldn't read ${video}`);
  const ocr = spawnSync("swift", [join(ROOT, "tools", "video", "ocr.swift"), frames], {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  rmSync(frames, { recursive: true, force: true });
  if (ocr.status !== 0) throw new Error(`OCR failed: ${ocr.stderr.slice(-500)}`);

  const rows = ocr.stdout.trimEnd().split("\n");
  const hits = [];
  let withText = 0;
  for (const row of rows) {
    const [file, text = ""] = row.split("\t");
    if (text) withText++;
    const squashed = text.replace(/[\s|]+/g, "");
    const shape = SHAPES.some((re) => re.test(text) || re.test(squashed));
    const env = keys.some((k) => squashed.includes(k));
    if (shape || env) {
      const n = Number(file.match(/\d+/)[0]);
      hits.push(
        `${((n - 1) / FPS).toFixed(1)} s (${shape ? "key shape" : ""}${env ? " .env key" : ""})`,
      );
    }
  }
  console.log(
    `${video}: ${rows.length} frames at ${FPS}/s, ${withText} with text, ${keys.length} .env keys checked, ${hits.length} hits`,
  );
  for (const h of hits) console.log(`  hit at ${h}`);
  if (hits.length > 0) failed = true;
}
if (failed) process.exit(1);
