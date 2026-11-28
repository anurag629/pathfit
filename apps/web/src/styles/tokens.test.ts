// P08.AC4, the part a test can check: the UI takes its colours, fonts and sizes from the design
// system's tokens (tokens.css, ported from the approved design system, D-047), never from values
// of its own. The rest of AC4 is the screenshots beside the approved screens.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const here = __dirname;
const read = (name: string) => readFileSync(join(here, name), "utf8");
const tokens = read("tokens.css");
const sheets = { "app.css": read("app.css"), "components.css": read("components.css") };

/** Every source file under src, for colours written inline. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

const defined = (css: string): Set<string> =>
  new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1] as string));

describe("the design system's tokens (P08.AC4)", () => {
  test("no colour is written outside tokens.css", () => {
    const colour = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;
    for (const [name, css] of Object.entries(sheets)) {
      const hits = css.split("\n").filter((line) => colour.test(line));
      expect(hits, name).toEqual([]);
    }
    for (const file of sources(join(here, ".."))) {
      const text = readFileSync(file, "utf8");
      expect(text.match(/#[0-9a-fA-F]{6}\b|\brgba?\(/g), file).toBeNull();
    }
  });

  test("brand.css holds the Relate logo's own two colours and no other (D-062)", () => {
    const brand = read("brand.css");
    const colours = [...brand.matchAll(/#[0-9a-fA-F]{3,8}\b|\brgba?\([^)]*\)|\bhsla?\([^)]*\)/g)];
    expect(colours.map((m) => m[0].toLowerCase())).toEqual(["#002b43", "#ffffff"]);
  });

  test("fonts come from the font tokens", () => {
    for (const [name, css] of Object.entries(sheets)) {
      const families = [...css.matchAll(/font-family:\s*([^;]+);/g)].map((m) => m[1]?.trim());
      expect(
        families.filter((f) => !f?.startsWith("var(--font-") && f !== "inherit"),
        name,
      ).toEqual([]);
    }
  });

  test("every token a stylesheet uses is defined", () => {
    const known = new Set([
      ...defined(tokens),
      ...defined(sheets["app.css"]),
      ...defined(sheets["components.css"]),
    ]);
    for (const [name, css] of Object.entries(sheets)) {
      const used = [...css.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1] as string);
      expect(
        used.filter((u) => !known.has(u)),
        name,
      ).toEqual([]);
    }
  });

  test("both themes define the same tokens", () => {
    const blocks = tokens.split(/\n(?=[^\s].*\{)/).filter((b) => /--ink:/.test(b));
    expect(blocks.length).toBeGreaterThanOrEqual(2);
    const [light, ...dark] = blocks.map((b) =>
      [...defined(b)]
        .filter(
          (t) => !t.startsWith("--font") && !t.startsWith("--space") && !t.startsWith("--radius"),
        )
        .sort(),
    );
    for (const theme of dark) expect(theme).toEqual(light);
  });
});
