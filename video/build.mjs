// P11 (D-053): builds a HyperFrames composition from an edit decision list, so the edit is data and
// a recapture or a new voice re-times everything without hand edits.
//
//   node video/build.mjs video/devpost-cut
//
// Reads <project>/edit.json (frames, cuts, camera moves, callouts), narration.json (what is said),
// audio/manifest.json (each line's measured length and word times, once the voice exists; until
// then lines are timed from their word count), footage/<clip>.json (the capture's marks and boxes)
// and terminal.json (real command output). Writes <project>/index.html and captions.srt.
//
// The timing model: a frame starts at a seam, its narration starts `lead` seconds later, and the
// frame ends `tail` seconds after the narration. Footage fills each frame from its segments in order;
// the last segment of a frame stretches or trims to fit.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const project = resolve(process.argv[2] ?? "");
const read = (f) => JSON.parse(readFileSync(join(project, f), "utf8"));
const edit = read("edit.json");
const narration = Object.fromEntries(read("narration.json").lines.map((l) => [l.id, l]));
const voice = existsSync(join(project, "audio", "manifest.json")) ? read("audio/manifest.json") : null;
const voiced = Object.fromEntries((voice?.lines ?? []).map((l) => [l.line, l]));
const W = 1920;
const H = 1080;
const WIN = edit.window ?? { x: 192, y: 28, w: 1536, h: 864 };
const S0 = WIN.w / W;
const LEAD = edit.lead ?? 0.55;
const TAIL = edit.tail ?? 0.6;
const SEAM = edit.seam ?? 1.2;
const r3 = (n) => Math.round(n * 1000) / 1000;
const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Narration lines: their length, and where each word falls (proportional until the voice exists).
function line(id) {
  const l = narration[id];
  if (!l) throw new Error(`no narration line ${id}`);
  const words = l.caption.split(/\s+/);
  const v = voiced[id];
  const seconds = v?.seconds ?? r3(words.length / 2.45 + 0.4);
  const times = v?.words?.length
    ? words.map((_, i) => v.words[Math.min(v.words.length - 1, Math.round((i * v.words.length) / words.length))].start)
    : (() => {
        const total = l.caption.length;
        let at = 0;
        return words.map((w) => {
          const t = (at / total) * (seconds - 0.3);
          at += w.length + 1;
          return t;
        });
      })();
  return { ...l, words, seconds, times, file: v ? `audio/${id}.wav` : null };
}

/** The time, from the start of the line, at which `phrase` is said. */
function sayAt(l, phrase) {
  const i = l.caption.indexOf(phrase);
  if (i < 0) throw new Error(`"${phrase}" isn't in ${l.id}`);
  const word = l.caption.slice(0, i).split(/\s+/).filter(Boolean).length;
  return l.times[Math.min(word, l.times.length - 1)];
}

const clips = {};
function clip(name) {
  clips[name] ??= read(`footage/${name}.json`);
  return clips[name];
}
function markT(c, label) {
  const m = clip(c).marks.find((x) => x.label === label);
  if (!m) throw new Error(`${c} has no mark ${label}`);
  return m.t;
}
/** A box: [x, y, w, h], "mark.name", "a.b+c.d" (their union), or {of, x: [0, 1], y: [0, 1]}. */
function box(c, ref) {
  if (Array.isArray(ref)) return ref;
  if (typeof ref === "object") {
    const [x, y, w, h] = box(c, ref.of);
    const [x0, x1] = ref.x ?? [0, 1];
    const [y0, y1] = ref.y ?? [0, 1];
    return [x + w * x0, y + h * y0, w * (x1 - x0), h * (y1 - y0)];
  }
  if (ref.includes("+")) {
    const bs = ref.split("+").map((r) => box(c, r));
    const x = Math.min(...bs.map((b) => b[0]));
    const y = Math.min(...bs.map((b) => b[1]));
    return [x, y, Math.max(...bs.map((b) => b[0] + b[2])) - x, Math.max(...bs.map((b) => b[1] + b[3])) - y];
  }
  const [label, name] = ref.split(".");
  const b = clip(c).marks.find((x) => x.label === label)?.boxes?.[name];
  if (!b) throw new Error(`${c} has no box ${ref}`);
  return b;
}
/** A source time: seconds, a mark label, or "label+1.5". */
function src(c, v) {
  if (typeof v === "number") return v;
  const [label, off] = v.split(/(?=[+-]\d)/);
  return (label === "end" ? clip(c).seconds : markT(c, label)) + Number(off ?? 0);
}

// Lay the frames out on the timeline.
let t = 0;
const frames = edit.frames.map((f, index) => {
  const l = f.line ? line(f.line) : null;
  const duration = f.duration ?? r3(LEAD + (l?.seconds ?? 0) + (f.hold ?? TAIL));
  const out = { ...f, index, start: r3(t), duration, l, voStart: l ? r3(t + (f.lead ?? LEAD)) : null };
  t += duration;
  return out;
});
const total = r3(t);

const html = [];
const tl = [];
const audio = [];
const captions = [];
// The Relate logo and mascot (D-062), copied byte for byte from docs/media/brand at every build.
// They are never animated, filtered or recolored: each appears on a cut and holds still, at its own
// proportions, on the light ground the logomark's navy is drawn for.
const BRAND = join(project, "..", "..", "docs", "media", "brand");
mkdirSync(join(project, "assets", "brand"), { recursive: true });
for (const f of ["relate-logomark.svg", "relate-archie-laptop.webp"]) {
  copyFileSync(join(BRAND, f), join(project, "assets", "brand", f));
}
const RELATE_LOCK = `<div class="relate-lock"><img src="assets/brand/relate-logomark.svg" alt="Relate"><span>Built on Relate</span></div>`;
const stations = edit.frames.filter((f) => f.station).map((f) => f.station);
const SX0 = 160;
const SXN = 1760;
const sx = (k) => r3(SX0 + ((SXN - SX0) * (k + 1)) / (stations.length + 1));
const LINE_Y = 520;

for (const f of frames) {
  const T = f.start;
  const id = f.id;
  if (f.l) {
    if (f.l.file) audio.push(`<audio id="vo-${id}" src="${f.l.file}" data-start="${f.voStart}" data-duration="${f.l.seconds}" data-track-index="10" data-volume="1"></audio>`);
    // Captions: chunks of up to 7 words, broken after punctuation where it falls.
    const chunks = [];
    let cur = [];
    f.l.words.forEach((w, i) => {
      cur.push(i);
      if (cur.length >= 7 || /[.,:;?!]$/.test(w) || i === f.l.words.length - 1) {
        chunks.push(cur);
        cur = [];
      }
    });
    if (f.captions === false) chunks.length = 0;
    chunks.forEach((c, k) => {
      const a = r3(f.voStart + f.l.times[c[0]]);
      const next = chunks[k + 1];
      const b = r3(next ? f.voStart + f.l.times[next[0]] : f.voStart + f.l.seconds + 0.15);
      const text = c.map((i) => f.l.words[i]).join(" ");
      captions.push({ a, b, text });
      html.push(`<div id="cap-${id}-${k}" class="clip cap" data-start="${a}" data-duration="${r3(b - a)}" data-track-index="9"><span>${esc(text)}</span></div>`);
    });
  }

  if (f.kind === "mark") {
    html.push(`<div id="${id}" class="clip scene" data-start="${T}" data-duration="${f.duration}" data-track-index="1">
  <div class="mark"><svg class="mark-svg" viewBox="0 0 520 60" width="520" height="60"><circle id="${id}-dot" cx="20" cy="30" r="14" class="st-open"/><line id="${id}-line" x1="34" y1="30" x2="474" y2="30" class="route" pathLength="1"/><rect id="${id}-end" x="474" y="14" width="32" height="32" class="term"/></svg>
  <div id="${id}-word" class="wordmark">Pathfit</div><div id="${id}-dek" class="dek">Hiring on a graph</div></div>
  ${RELATE_LOCK}</div>`);
    tl.push(`tl.fromTo("#${id}-dot",{scale:0,transformOrigin:"50% 50%"},{scale:1,duration:0.35,ease:"power3.out"},${T + 0.1});`);
    tl.push(`tl.fromTo("#${id}-line",{strokeDashoffset:1},{strokeDashoffset:0,duration:0.7,ease:"power2.inOut"},${T + 0.35});`);
    tl.push(`tl.fromTo("#${id}-end",{scale:0,transformOrigin:"50% 50%"},{scale:1,duration:0.3,ease:"power3.out"},${T + 1.0});`);
    tl.push(`tl.fromTo("#${id}-word",{y:30,opacity:0},{y:0,opacity:1,duration:0.5,ease:"power3.out"},${T + 1.15});`);
    tl.push(`tl.fromTo("#${id}-dek",{opacity:0},{opacity:1,duration:0.5,ease:"power2.out"},${T + 1.45});`);
  }

  if (f.kind === "footage" || f.kind === "terminal") {
    html.push(`<div id="${id}-win" class="clip win" data-start="${T}" data-duration="${f.duration}" data-track-index="2"></div>`);
    tl.push(`tl.fromTo("#${id}-win",{y:36,opacity:0},{y:0,opacity:1,duration:0.6,ease:"power3.out"},${T + 0.25});`);
  }

  if (f.kind === "footage") {
    const c = f.clip;
    // Segments in order. One starts where the line says its phrase (`say`), or where the one
    // before it ends (`to`); the last one fills what's left of the frame.
    const starts = [];
    f.segments.forEach((s, i) => {
      if (i === 0) starts.push(T);
      else if (s.say) starts.push(r3(f.voStart + sayAt(f.l, s.say) - (s.early ?? 0.12)));
      else {
        const p = f.segments[i - 1];
        starts.push(r3(starts[i - 1] + src(p.clip ?? c, p.to) - src(p.clip ?? c, p.from)));
      }
    });
    const segs = f.segments.map((s, i) => {
      const sc = s.clip ?? c;
      const want = r3((starts[i + 1] ?? T + f.duration) - starts[i]);
      const room = clip(sc).seconds - 0.05;
      // A segment that would run off the end of its clip starts earlier in it instead.
      const from = Math.max(0, Math.min(src(sc, s.from), r3(room - want)));
      const dur = r3(Math.min(want, room - from));
      if (from < src(sc, s.from) - 0.5) console.warn(`${id}: segment ${i} starts ${r3(src(sc, s.from) - from)} s early to fit`);
      if (dur < want - 0.05) console.warn(`${id}: segment ${i} runs out ${r3(want - dur)} s early; capture a longer hold`);
      return { clip: sc, from, dur, at: starts[i], cutBefore: s.cut ?? null };
    });
    const map = (s) => {
      for (const g of segs) {
        if (g.clip === c && s >= g.from && s <= g.from + g.dur + 0.001) return r3(g.at + (s - g.from));
      }
      throw new Error(`${id}: source ${s} s isn't in any segment`);
    };
    html.push(`<div id="${id}-view" class="view"><div id="${id}-cam" class="cam">`);
    segs.forEach((g, i) => {
      html.push(`<video id="${id}-v${i}" src="footage/${g.clip}.mp4" muted playsinline data-start="${g.at}" data-duration="${g.dur}" data-media-start="${r3(g.from)}" data-track-index="3"></video>`);
    });
    // Callouts live in the footage's own pixels, so they ride the camera.
    (f.callouts ?? []).forEach((co, i) => {
      const a = co.say ? r3(f.voStart + sayAt(f.l, co.say)) : map(src(c, co.src));
      const b = co.until ? r3(f.voStart + sayAt(f.l, co.until)) : r3(T + f.duration);
      const [x, y, w, h] = box(co.clip ?? c, co.box);
      const side = co.side ?? "right";
      // gap: pixels between the box and the dot, so the dot doesn't sit on the text it marks.
      const gap = co.gap ?? 0;
      const ax = side === "right" ? x + w + gap : side === "left" ? x - gap : x + w / 2;
      const ay = side === "below" ? y + h + gap : side === "above" ? y - gap : y + h / 2;
      const len = co.len ?? 70;
      html.push(`<div id="${id}-co${i}" class="clip co co-${side}${co.tone ? ` co-${co.tone}` : ""}" style="left:${ax}px;top:${ay}px;--len:${len}px" data-start="${a}" data-duration="${r3(b - a)}" data-track-index="4"><i class="co-dot"></i><i class="co-lead"></i><span class="co-pill">${esc(co.text)}</span></div>`);
      tl.push(`tl.fromTo("#${id}-co${i} .co-pill",{opacity:0,scale:0.9},{opacity:1,scale:1,duration:0.4,ease:"power3.out"},${a + 0.12});`);
      tl.push(`tl.fromTo("#${id}-co${i} .co-lead",{scaleX:0},{scaleX:1,duration:0.3,ease:"power2.out"},${a});`);
    });
    html.push(`</div></div>`);
    // Cut ticks: a jump over a wait on the model is said on screen.
    segs.forEach((g, i) => {
      if (!g.cutBefore || i === 0) return;
      const skipped = r3(g.from - (segs[i - 1].from + segs[i - 1].dur));
      // Under half a second isn't a cut worth saying; below zero the footage steps back.
      if (skipped < 0) console.warn(`${id}: segment ${i} steps back ${-skipped} s in its clip`);
      if (skipped < 0.5) return;
      html.push(`<div id="${id}-cut${i}" class="clip cut" data-start="${g.at}" data-duration="1.6" data-track-index="5">${esc(g.cutBefore)} · cut ${skipped.toFixed(1)} s</div>`);
      tl.push(`tl.fromTo("#${id}-cut${i}",{opacity:0,x:12},{opacity:1,x:0,duration:0.25,ease:"power3.out"},${g.at});`);
      tl.push(`tl.to("#${id}-cut${i}",{opacity:0,duration:0.3,ease:"power2.in"},${g.at + 1.25});`);
    });
    // Camera: each move centers a box at a zoom and holds until the next move.
    tl.push(`tl.set("#${id}-cam",{x:0,y:0,scale:${S0}},${T});`);
    for (const m of f.camera ?? []) {
      const at = m.say ? r3(f.voStart + sayAt(f.l, m.say) + (m.offset ?? 0)) : r3(map(src(c, m.src)) + (m.offset ?? 0));
      let x = 0;
      let y = 0;
      let s = S0;
      if (m.box) {
        const [bx, by, bw, bh] = box(m.clip ?? c, m.box);
        s = S0 * (m.zoom ?? 1.35);
        x = Math.min(0, Math.max(WIN.w - W * s, WIN.w / 2 - (bx + bw / 2) * s));
        y = Math.min(0, Math.max(WIN.h - H * s, WIN.h / 2 - (by + bh / 2) * s));
      }
      tl.push(`tl.to("#${id}-cam",{x:${r3(x)},y:${r3(y)},scale:${r3(s)},duration:${m.dur ?? 1},ease:"power2.inOut"},${at});`);
    }
  }

  if (f.kind === "terminal") {
    // One block per command: each types in, its real output follows, and the next one replaces it.
    const term = existsSync(join(project, "terminal.json"))
      ? read("terminal.json")
      : (console.warn(`${id}: no terminal.json yet; run tools/video/terminal.mjs`), { commands: [] });
    const blocks = [];
    let k = 0;
    term.commands.forEach((cmd, ci) => {
      const at = r3(f.voStart + sayAt(f.l, f.cues[ci]) - 0.2);
      const typing = r3(Math.min(1.5, cmd.cmd.length * 0.02));
      const rows = cmd.lines.map((ln, li) => {
        const lid = `${id}-l${k++}`;
        tl.push(`tl.fromTo("#${lid}",{opacity:0},{opacity:1,duration:0.01},${r3(at + typing + 0.3 + li * (cmd.pace ?? 0.06))});`);
        return `<div id="${lid}" class="tline">${esc(ln) || "&nbsp;"}</div>`;
      });
      blocks.push(`<div id="${id}-b${ci}" class="tblock"><div class="tcmd"><span class="tp">$</span> <span id="${id}-c${ci}-t" class="tt">${esc(cmd.cmd)}</span></div>${rows.join("")}</div>`);
      tl.push(`tl.fromTo("#${id}-b${ci}",{opacity:0},{opacity:1,duration:0.01},${at});`);
      tl.push(`tl.fromTo("#${id}-c${ci}-t",{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0 0% 0 0)",duration:${typing},ease:"none"},${at});`);
      if (ci > 0) tl.push(`tl.to("#${id}-b${ci - 1}",{opacity:0,y:-30,duration:0.3,ease:"power2.in"},${r3(at - 0.35)});`);
    });
    html.push(`<div id="${id}-term" class="clip term-win" data-start="${T}" data-duration="${f.duration}" data-track-index="3">${blocks.join("")}</div>`);
    tl.push(`tl.fromTo("#${id}-term",{y:36,opacity:0},{y:0,opacity:1,duration:0.6,ease:"power3.out"},${T + 0.25});`);
  }

  if (f.kind === "close") {
    const labels = stations
      .map((name, k) => `<g><circle cx="${sx(k)}" cy="${LINE_Y}" r="15" class="st-done"/><text x="${sx(k)}" y="${LINE_Y + 62}" class="st-label">${esc(name)}</text></g>`)
      .join("");
    html.push(`<div id="${id}" class="clip scene" data-start="${T}" data-duration="${f.duration}" data-track-index="1">
  <div id="${id}-claim" class="claim">${esc(f.l?.caption ?? "")}</div>
  <svg class="spine" viewBox="0 0 1920 1080" width="1920" height="1080"><circle cx="${SX0}" cy="${LINE_Y}" r="15" class="st-open"/><line x1="${SX0 + 15}" y1="${LINE_Y}" x2="${sx(stations.length - 1)}" y2="${LINE_Y}" class="route"/><line id="${id}-last" x1="${sx(stations.length - 1)}" y1="${LINE_Y}" x2="${SXN - 18}" y2="${LINE_Y}" class="route" pathLength="1"/>${labels}<rect id="${id}-end" x="${SXN - 18}" y="${LINE_Y - 18}" width="36" height="36" class="term"/></svg>
  <div id="${id}-foot" class="foot"><span>github.com/anurag629/pathfit</span><span>docker compose up</span></div>
  <div class="relate-end"><img class="archie" src="assets/brand/relate-archie-laptop.webp" alt="Archie, the Relate mascot"><div class="relate-col">${RELATE_LOCK.replace("relate-lock", "relate-lock relate-lock--end")}<div class="relate-tm">Relate and its logo and mascot are trademarks of Neo4j, Inc. Pathfit isn't affiliated with or endorsed by Neo4j.</div></div></div></div>`);
    tl.push(`tl.fromTo("#${id}-last",{strokeDashoffset:1},{strokeDashoffset:0,duration:0.7,ease:"power2.inOut"},${T + 0.2});`);
    tl.push(`tl.fromTo("#${id}-end",{scale:0,transformOrigin:"50% 50%"},{scale:1,duration:0.35,ease:"power3.out"},${T + 0.85});`);
    tl.push(`tl.fromTo("#${id}-claim",{y:40,opacity:0},{y:0,opacity:1,duration:0.6,ease:"power3.out"},${f.voStart})`);
    tl.push(`tl.fromTo("#${id}-foot",{opacity:0},{opacity:1,duration:0.5,ease:"power2.out"},${f.voStart + 0.6});`);
  }

  // The seam into this frame: the route line accumulates a station named for the beat.
  if (f.station) {
    const k = stations.indexOf(f.station);
    const done = stations
      .slice(0, k)
      .map((name, j) => `<circle cx="${sx(j)}" cy="${LINE_Y}" r="13" class="st-done"/><text x="${sx(j)}" y="${LINE_Y + 56}" class="st-label">${esc(name)}</text>`)
      .join("");
    const a = r3(T - SEAM / 2);
    html.push(`<div id="${id}-seam" class="clip seam" data-start="${a}" data-duration="${SEAM}" data-track-index="7"><svg class="spine" viewBox="0 0 1920 1080" width="1920" height="1080"><circle cx="${SX0}" cy="${LINE_Y}" r="15" class="st-open"/>${k > 0 ? `<line x1="${SX0 + 15}" y1="${LINE_Y}" x2="${sx(k - 1)}" y2="${LINE_Y}" class="route"/>` : ""}<line id="${id}-seg" x1="${k > 0 ? sx(k - 1) : SX0 + 15}" y1="${LINE_Y}" x2="${sx(k)}" y2="${LINE_Y}" class="route" pathLength="1"/>${done}<circle id="${id}-st" cx="${sx(k)}" cy="${LINE_Y}" r="20" class="st-new"/></svg><div id="${id}-name" class="st-name" style="left:${sx(k)}px">${esc(f.station)}</div></div>`);
    tl.push(`tl.fromTo("#${id}-seam .spine, #${id}-seam .st-name",{opacity:0},{opacity:1,duration:0.2,ease:"power2.out"},${a});`);
    tl.push(`tl.fromTo("#${id}-seam",{backgroundColor:"rgba(246,247,244,0)"},{backgroundColor:"rgba(246,247,244,1)",duration:0.22,ease:"power2.out"},${a});`);
    tl.push(`tl.fromTo("#${id}-seg",{strokeDashoffset:1},{strokeDashoffset:0,duration:0.42,ease:"power2.inOut"},${a + 0.18});`);
    tl.push(`tl.fromTo("#${id}-st",{scale:0,transformOrigin:"50% 50%"},{scale:1,duration:0.3,ease:"power3.out"},${a + 0.55});`);
    tl.push(`tl.fromTo("#${id}-name",{y:16,opacity:0},{y:0,opacity:1,duration:0.3,ease:"power3.out"},${a + 0.55});`);
    tl.push(`tl.to("#${id}-seam",{opacity:0,duration:0.3,ease:"power2.in"},${a + SEAM - 0.32});`);
    audio.push(`<audio id="tick-${id}" src="audio/tick.wav" data-start="${r3(a + 0.55)}" data-duration="0.4" data-track-index="11" data-volume="0.5"></audio>`);
  }
}

// The station tick: a short sine pluck, made here so there's no license question.
const tick = join(project, "audio", "tick.wav");
if (!existsSync(tick)) {
  mkdirSync(join(project, "audio"), { recursive: true });
  spawnSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=1046:duration=0.35", "-af", "afade=t=out:st=0.02:d=0.33,volume=0.6", "-ar", "48000", tick]);
}

const fonts = [
  ["Barlow Semi Condensed", 600, "barlow-semi-condensed-latin-600-normal"],
  ["Barlow Semi Condensed", 700, "barlow-semi-condensed-latin-700-normal"],
  ["Public Sans", 400, "public-sans-latin-400-normal"],
  ["Public Sans", 600, "public-sans-latin-600-normal"],
  ["IBM Plex Mono", 400, "ibm-plex-mono-latin-400-normal"],
  ["IBM Plex Mono", 500, "ibm-plex-mono-latin-500-normal"],
]
  .map(([family, weight, file]) => `@font-face{font-family:"${family}";font-weight:${weight};font-style:normal;src:url("assets/fonts/${file}.woff2") format("woff2");}`)
  .join("\n");

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=1920, height=1080" />
<!-- Generated by video/build.mjs from edit.json; edit that, not this file. -->
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<style>
${fonts}
*{margin:0;padding:0;box-sizing:border-box}
html,body{margin:0;width:1920px;height:1080px;overflow:hidden;background:#f6f7f4}
#root{position:relative;width:100%;height:100%;overflow:hidden;background:#f6f7f4;font-family:"Public Sans",sans-serif;color:#141d18}
.ground{position:absolute;inset:0;background-image:radial-gradient(#d3d9d4 1.6px,transparent 1.6px);background-size:32px 32px;opacity:0.55}
.scene{width:100%;height:100%}
.mark{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;padding-bottom:120px}
.wordmark{font-family:"Barlow Semi Condensed";font-weight:700;font-size:132px;letter-spacing:-0.01em;line-height:1}
.dek{font-family:"Barlow Semi Condensed";font-weight:600;font-size:40px;color:#525e57}
.route{stroke:#0a7653;stroke-width:9;stroke-linecap:butt;stroke-dasharray:1 0}
line[pathLength]{stroke-dasharray:1}
.st-open{fill:#f6f7f4;stroke:#141d18;stroke-width:6}
.st-done{fill:#ffffff;stroke:#0a7653;stroke-width:6}
.st-new{fill:#0a7653;stroke:#0a7653;stroke-width:6}
.term{fill:#141d18}
.st-label{font-family:"Barlow Semi Condensed";font-weight:600;font-size:${edit.stationLabelSize ?? 30}px;fill:#525e57;text-anchor:middle}
.spine{position:absolute;left:0;top:0}
.seam{width:100%;height:100%;z-index:7}
.st-name{position:absolute;top:${LINE_Y - 150}px;transform:translateX(-50%);font-family:"Barlow Semi Condensed";font-weight:700;font-size:76px;white-space:nowrap}
.win{left:${WIN.x}px!important;top:${WIN.y}px!important;width:${WIN.w}px;height:${WIN.h}px;background:#ffffff;border:3px solid #d3d9d4;border-radius:3px;box-shadow:0 2px 0 #141d1814,0 24px 48px -20px #141d1850}
.view{position:absolute;left:${WIN.x}px;top:${WIN.y}px;width:${WIN.w}px;height:${WIN.h}px;overflow:hidden;border-radius:3px;z-index:3}
.cam{position:absolute;left:0;top:0;width:1920px;height:1080px;transform-origin:0 0;transform:scale(${S0})}
.cam video{position:absolute;left:0;top:0;width:1920px;height:1080px}
.co{position:absolute;width:0;height:0;z-index:4}
.co-dot{position:absolute;left:-11px;top:-11px;width:22px;height:22px;border-radius:50%;background:#fff;border:5px solid #0a7653;display:block}
.co-lead{position:absolute;top:-3px;height:6px;width:var(--len);background:#0a7653;display:block;transform-origin:0 50%}
.co-pill{position:absolute;top:-30px;white-space:nowrap;background:#e0f1e8;border:3px solid #0a7653;border-radius:3px;padding:8px 18px;font:600 34px/1.2 "Public Sans";color:#141d18;display:block;transform-origin:0 50%}
.co-right .co-lead{left:0}.co-right .co-pill{left:var(--len)}
.co-left .co-lead{right:0;transform-origin:100% 50%}.co-left .co-pill{right:var(--len);transform-origin:100% 50%}
.co-below .co-lead{left:-3px;top:0;width:6px;height:var(--len);transform-origin:50% 0}.co-below .co-pill{top:var(--len);left:-60px}
.co-above .co-lead{left:-3px;top:auto;bottom:0;width:6px;height:var(--len);transform-origin:50% 100%}.co-above .co-pill{top:auto;bottom:var(--len);left:-60px}
.co-session .co-dot{border-color:#8b3aa3}.co-session .co-lead{background:#8b3aa3}.co-session .co-pill{border-color:#8b3aa3;background:#f3e8f6}
.cut{left:auto!important;right:${W - WIN.x - WIN.w + 24}px;top:${WIN.y + 24}px!important;width:auto!important;height:auto!important;z-index:6;font:500 26px/1 "IBM Plex Mono";color:#525e57;background:#ffffff;border:2px solid #d3d9d4;border-radius:3px;padding:10px 14px}
.term-win{left:${WIN.x}px!important;top:${WIN.y}px!important;width:${WIN.w}px!important;height:${WIN.h}px!important;background:#141d18;border-radius:3px;overflow:hidden;z-index:3}
.tblock{position:absolute;left:56px;right:56px;top:40px}
.tcmd{display:flex;gap:18px;font:500 30px/1.5 "IBM Plex Mono";color:#ffffff;margin:18px 0 10px}
.tp{color:#3cc48f}
.tt{display:block;flex:1}
.tline{font:400 25px/1.34 "IBM Plex Mono";color:#c9d2cc;white-space:pre-wrap;word-break:break-all}
.claim{position:absolute;left:160px;right:160px;top:220px;font-family:"Barlow Semi Condensed";font-weight:700;font-size:104px;line-height:1.02;text-align:center}
.relate-lock{position:absolute;left:0;right:0;top:880px;display:flex;justify-content:center;align-items:center;gap:22px;font-family:"Barlow Semi Condensed";font-weight:600;font-size:44px;line-height:1;color:#141d18}
.relate-lock img{height:52px;width:auto;display:block}
.relate-end{position:absolute;left:0;right:0;top:790px;display:flex;justify-content:center;align-items:center;gap:40px}
.relate-end .archie{width:210px;height:210px;display:block}
.relate-col{display:flex;flex-direction:column;gap:18px}
.relate-lock--end{position:static;justify-content:flex-start}
.relate-tm{max-width:760px;font:400 24px/1.35 "Public Sans";color:#525e57}
.foot{position:absolute;left:0;right:0;top:700px;display:flex;justify-content:center;gap:64px;font:500 34px/1 "IBM Plex Mono";color:#141d18}
.cap{top:auto!important;bottom:34px;left:0!important;width:100%!important;height:auto!important;display:flex;justify-content:center;z-index:8}
.cap span{display:block;max-width:1500px;background:#141d18;color:#ffffff;font:600 38px/1.3 "Public Sans";padding:12px 26px;border-radius:3px;text-align:center}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="1920" data-height="1080" data-fps="30">
<div class="ground"></div>
${html.join("\n")}
${audio.join("\n")}
</div>
<script>
const tl = gsap.timeline({ paused: true });
${tl.join("\n")}
window.__timelines["main"] = tl;
tl.seek(0);
</script>
</body>
</html>
`;
writeFileSync(join(project, "index.html"), page);

const ts = (s) => {
  const ms = Math.round(s * 1000);
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};
writeFileSync(
  join(project, "captions.srt"),
  captions.map((c, i) => `${i + 1}\n${ts(c.a)} --> ${ts(c.b)}\n${c.text}\n`).join("\n"),
);
const chapters = frames.filter((f) => f.chapter);
if (chapters.length > 0) {
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  writeFileSync(
    join(project, "chapters.txt"),
    `${chapters.map((f, i) => `${mmss(i === 0 ? 0 : f.start)} ${f.chapter}`).join("\n")}\n`,
  );
}
console.log(`${frames.length} frames, ${total.toFixed(1)} s${voice ? "" : " (estimated: no voice yet)"}`);
for (const f of frames) console.log(`  ${f.id.padEnd(16)} ${f.start.toFixed(1).padStart(6)} s  ${f.duration.toFixed(1)} s`);
