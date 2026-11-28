// P08.T12 (D-062): the app's Relate marks are the ones in docs/media/brand, unmodified. The
// mascot is the same file byte for byte, and the inline logomark draws the file's own paths in
// the file's own two colors.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RELATE_PATHS } from "./relate-mark.tsx";

const brand = (name: string) => new URL(`../../../docs/media/brand/${name}`, import.meta.url);
const sha = (file: URL) => createHash("sha256").update(readFileSync(file)).digest("hex");

describe("the Relate marks in the app", () => {
  it("serves the mascot file unchanged", () => {
    const served = new URL("../public/brand/relate-archie-laptop.webp", import.meta.url);
    expect(sha(served)).toBe(sha(brand("relate-archie-laptop.webp")));
  });

  it("draws the logomark's own paths", () => {
    const svg = readFileSync(brand("relate-logomark.svg"), "utf8");
    const paths = [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
    expect(paths).toEqual([...RELATE_PATHS]);
  });

  it("colors it the way the file does, navy on light and white on dark", () => {
    const svg = readFileSync(brand("relate-logomark.svg"), "utf8");
    expect(svg).toContain("path{fill:#002B43}");
    expect(svg).toContain("@media (prefers-color-scheme:dark){path{fill:#fff}}");
    const css = readFileSync(new URL("./styles/brand.css", import.meta.url), "utf8");
    expect(css).toMatch(/\[data-theme="light"\] \{\n {2}--relate-mark: #002b43;/);
    expect(css).toMatch(/\[data-theme="dark"\] \{\n {2}--relate-mark: #ffffff;/);
  });
});
