// P11.T04: records one clip of the running app at 1920x1080 for the HyperFrames edit (D-053).
// Chromium's screencast sends a JPEG for each frame it paints, with its time; ffmpeg turns them into
// a constant 30 fps H.264 clip. A sidecar JSON keeps the marks the spec sets (a card shown, a turn
// ended), so the edit can cut the waits on the model.
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { CDPSession, Locator, Page } from "@playwright/test";

interface Frame {
  file: string;
  /** Seconds since the epoch, from the screencast. */
  at: number;
}

/** A box in the clip's own pixels (1920x1080): x, y, width, height. */
export type Box = [number, number, number, number];

export interface Mark {
  label: string;
  /** Seconds from the start of the clip. */
  t: number;
  /** Where named elements were on screen at that moment, for the edit's zooms and callouts. */
  boxes?: Record<string, Box>;
}

export class Recorder {
  private cdp: CDPSession | undefined;
  private frames: Frame[] = [];
  private marks: { label: string; at: number; boxes?: Record<string, Box> }[] = [];
  private name = "";
  private dir = "";

  private readonly page: Page;
  private readonly out: string;

  constructor(page: Page, out: string) {
    this.page = page;
    this.out = resolve(out);
    mkdirSync(this.out, { recursive: true });
  }

  async start(name: string): Promise<void> {
    this.name = name;
    this.dir = join(this.out, ".frames", name);
    rmSync(this.dir, { recursive: true, force: true });
    mkdirSync(this.dir, { recursive: true });
    this.frames = [];
    this.marks = [];
    const cdp = await this.page.context().newCDPSession(this.page);
    this.cdp = cdp;
    cdp.on("Page.screencastFrame", (frame) => {
      const file = join(this.dir, `${String(this.frames.length).padStart(6, "0")}.jpg`);
      writeFileSync(file, Buffer.from(frame.data, "base64"));
      this.frames.push({ file, at: frame.metadata.timestamp ?? Date.now() / 1000 });
      cdp.send("Page.screencastFrameAck", { sessionId: frame.sessionId }).catch(() => {});
    });
    await cdp.send("Page.startScreencast", {
      format: "jpeg",
      quality: 92,
      maxWidth: 1920,
      maxHeight: 1080,
      everyNthFrame: 1,
    });
  }

  /** Marks a moment, with the on-screen boxes of any elements the edit will point at. */
  async mark(label: string, elements: Record<string, Locator> = {}): Promise<void> {
    const at = Date.now() / 1000;
    const scale = 1920 / (this.page.viewportSize()?.width ?? 1280);
    const boxes: Record<string, Box> = {};
    for (const [name, locator] of Object.entries(elements)) {
      const b = await locator.boundingBox();
      if (!b) throw new Error(`${this.name}: ${name} isn't on screen at ${label}`);
      boxes[name] = [b.x, b.y, b.width, b.height].map((v) => Math.round(v * scale)) as Box;
    }
    this.marks.push(Object.keys(boxes).length > 0 ? { label, at, boxes } : { label, at });
  }

  /** Stops, encodes `<name>.mp4`, writes `<name>.json`, and returns the clip's length. */
  async stop(): Promise<number> {
    if (!this.cdp) throw new Error("not recording");
    await this.cdp.send("Page.stopScreencast");
    await this.cdp.detach();
    this.cdp = undefined;
    const end = Date.now() / 1000;
    const first = this.frames[0];
    if (!first) throw new Error(`${this.name}: no frames`);
    // The concat demuxer shows each frame for its duration. The last frame is listed twice so its
    // duration counts, and ffmpeg 9 then counts it twice, so the output is cut to the real length.
    const list = this.frames.map((f, i) => {
      const next = this.frames[i + 1]?.at ?? end;
      return `file '${f.file}'\nduration ${Math.max(next - f.at, 0.001).toFixed(4)}`;
    });
    list.push(`file '${this.frames.at(-1)?.file}'`);
    const listFile = join(this.dir, "frames.txt");
    writeFileSync(listFile, `${list.join("\n")}\n`);
    const mp4 = join(this.out, `${this.name}.mp4`);
    const seconds = end - first.at;
    const encode = spawnSync(
      "ffmpeg",
      [
        ...["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", listFile],
        ...["-vf", "scale=1920:1080:flags=lanczos,fps=30,format=yuv420p"],
        ...["-t", seconds.toFixed(3), "-c:v", "libx264", "-crf", "16", "-preset", "slow"],
        ...["-movflags", "+faststart", mp4],
      ],
      { encoding: "utf8" },
    );
    if (encode.status !== 0) throw new Error(`ffmpeg failed for ${this.name}: ${encode.stderr}`);
    const marks: Mark[] = this.marks.map((m) => ({
      label: m.label,
      t: Math.round((m.at - first.at) * 1000) / 1000,
      ...(m.boxes ? { boxes: m.boxes } : {}),
    }));
    writeFileSync(
      join(this.out, `${this.name}.json`),
      `${JSON.stringify({ clip: `${this.name}.mp4`, seconds: Math.round(seconds * 1000) / 1000, frames: this.frames.length, marks }, null, 2)}\n`,
    );
    rmSync(this.dir, { recursive: true, force: true });
    return seconds;
  }
}

/** A visible pointer, since a screencast shows none: it follows the mouse and ripples on press. */
export const POINTER_SCRIPT = `(() => {
  const install = () => {
    if (document.getElementById("pf-pointer")) return;
    const pointer = document.createElement("div");
    pointer.id = "pf-pointer";
    pointer.innerHTML = '<svg width="26" height="26" viewBox="0 0 26 26"><path d="M4 2 L4 20 L9 15.5 L12.5 23 L15.5 21.7 L12 14.5 L19 14.5 Z" fill="#141414" stroke="#ffffff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(pointer.style, { position: "fixed", left: "0", top: "0", zIndex: "2147483647", pointerEvents: "none", transform: "translate(-200px, -200px)" });
    document.documentElement.appendChild(pointer);
    addEventListener("mousemove", (e) => { pointer.style.transform = "translate(" + (e.clientX - 4) + "px, " + (e.clientY - 2) + "px)"; }, true);
    addEventListener("mousedown", (e) => {
      const ring = document.createElement("div");
      Object.assign(ring.style, { position: "fixed", left: (e.clientX - 18) + "px", top: (e.clientY - 18) + "px", width: "36px", height: "36px", borderRadius: "50%", border: "2px solid #1f6f4a", zIndex: "2147483646", pointerEvents: "none" });
      document.documentElement.appendChild(ring);
      ring.animate([{ transform: "scale(0.4)", opacity: 0.9 }, { transform: "scale(1.4)", opacity: 0 }], { duration: 450, easing: "ease-out" }).onfinish = () => ring.remove();
    }, true);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install);
  else install();
})();`;
