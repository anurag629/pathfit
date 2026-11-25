import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { envKeyPrefixes, keyLines, MADE_UP } from "./key-shapes.ts";

// Every value below is made up. Fakes are assembled at run time so this file holds no key shape.
const fakeOpenAI = ["sk", "proj", "Zx9Qw8Er7Ty6Ui5Op4As3Df2"].join("-");
const fakeGemini = `${"AI"}za${"SyZx9Qw8Er7Ty6Ui5Op4As3Df2Gh1Jk0L"}`;
const fakeOpenRouter = ["sk", "or", "v1", "0a1b2c3d4e5f60718293a4b5c6d7e8f9"].join("-");

describe("keyLines (C38)", () => {
  it("finds an OpenAI, OpenRouter or Gemini key, by line", () => {
    const text = ["const a = 1;", `OPENAI_API_KEY=${fakeOpenAI}`, "", `key: "${fakeGemini}"`].join(
      "\n",
    );
    expect(keyLines(text)).toEqual([2, 4]);
    expect(keyLines(`x ${fakeOpenRouter}`)).toEqual([1]);
  });

  it("lets the made-up test keys through, and nothing that only starts like one", () => {
    for (const key of MADE_UP) expect(keyLines(`k = "${key}"`)).toEqual([]);
    expect(keyLines(`k = "${[...MADE_UP][0]}X"`)).toEqual([1]);
  });

  it("ignores short or masked strings, and words that hold the prefix", () => {
    expect(keyLines("sk-proj-****abcd and sk-short and the AIza prefix")).toEqual([]);
    expect(keyLines("s-pl-gdansk-management-college, s-ua-donetsk-national-technical")).toEqual([]);
  });

  it("finds the start of a key from .env, whatever its shape", () => {
    const dir = mkdtempSync(join(tmpdir(), "keyscan-"));
    const env = join(dir, ".env");
    writeFileSync(env, "# made up\nOTHER_API_KEY=zz-made-up-0123456789\nPATHFIT_PORT=9000\n");
    const prefixes = envKeyPrefixes(env);
    expect(prefixes).toEqual(["zz-made-up-0"]);
    expect(keyLines("a\nlog: zz-made-up-0123456789\n", prefixes)).toEqual([2]);
    expect(envKeyPrefixes(join(dir, "missing"))).toEqual([]);
  });
});
