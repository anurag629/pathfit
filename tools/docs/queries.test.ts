// P10.AC2: every query in the docs runs as written with the Relate CLI and prints what the page
// says it prints (blocks.ts says how a block is run). Inspection one-liners in `sh` blocks
// (`relate --read-only -d ... "MATCH ..."`) run too, and every relative link in the docs must
// point at a file that exists. After a data change, `pnpm docs:results` rewrites the tables.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { runRelate } from "../../packages/relate-kit/src/cli.ts";
import {
  cypherBlocks,
  DEFAULT_STORE,
  LINK_DOCS,
  QUERY_DOCS,
  ROOT,
  relativeLinks,
  runBlock,
  shellQueries,
} from "./blocks.ts";

describe("reading the docs", () => {
  it("finds a block, its store marker and the table under it", () => {
    const md = [
      "Intro",
      "<!-- store: data/demo-session.rl -->",
      "```cypher",
      "MATCH (n)",
      "RETURN count(*) AS n;",
      "```",
      "",
      "| n |",
      "|---|",
      "| 3 |",
      "",
      "```cypher",
      "RETURN 1 AS one;",
      "```",
    ].join("\n");
    expect(cypherBlocks("x.md", md)).toEqual([
      {
        file: "x.md",
        line: 3,
        store: "data/demo-session.rl",
        text: "MATCH (n)\nRETURN count(*) AS n;",
        expected: "| n |\n|---|\n| 3 |",
        table: { start: 7, end: 10 },
      },
      {
        file: "x.md",
        line: 12,
        store: DEFAULT_STORE,
        text: "RETURN 1 AS one;",
        expected: null,
        table: { start: 14, end: 14 },
      },
    ]);
  });

  it("finds inspection one-liners and relative links", () => {
    const md = [
      "```sh",
      'relate --read-only -d ./data/pathfit.rl "MATCH (n) RETURN count(*) AS n"',
      "relate --read-only -d data/pathfit.rl",
      "```",
      "See [the queries](docs/queries.md#running-them), [Relate](https://relatedb.ai),",
      '[a heading](#setup) and <img src="docs/media/hero.png" alt="">.',
    ].join("\n");
    expect(shellQueries(md)).toEqual([
      ["--read-only", "-d", "./data/pathfit.rl", "MATCH (n) RETURN count(*) AS n"],
    ]);
    expect(relativeLinks(md)).toEqual(["docs/queries.md", "docs/media/hero.png"]);
  });
});

const docs = QUERY_DOCS.filter((f) => existsSync(join(ROOT, f))).map((f) => ({
  file: f,
  text: readFileSync(join(ROOT, f), "utf8"),
}));
const queries = docs.flatMap((d) => cypherBlocks(d.file, d.text));
const oneLiners = docs.flatMap((d) => shellQueries(d.text).map((args) => ({ file: d.file, args })));

describe("the docs' queries run as written (P10.AC2)", () => {
  it("has the page's queries to run", () => {
    expect(queries.filter((q) => q.file === "docs/queries.md").length).toBeGreaterThanOrEqual(9);
  });

  it.each(queries.map((q) => [`${q.file}:${q.line}`, q] as const))(
    "%s",
    (_where, q) => {
      expect(existsSync(join(ROOT, q.store)), `${q.store} is missing`).toBe(true);
      const run = runBlock(q);
      expect(run.code, run.stderr).toBe(0);
      const printed = run.stdout.trim();
      if (q.expected === null) {
        expect(printed.split("\n").length, "the query returned no rows").toBeGreaterThan(2);
      } else {
        expect(printed, "run pnpm docs:results after a data change").toBe(q.expected.trim());
      }
      // A whole-graph count takes about 1.6 s alone and passed 5 s on a busy CI runner.
    },
    30_000,
  );

  it.each(oneLiners.map((o) => [`${o.file}: relate ${o.args.join(" ")}`, o] as const))(
    "%s",
    (_what, o) => {
      const run = runRelate(o.args, undefined, 120_000);
      expect(run.code, run.stderr).toBe(0);
      expect(run.stdout.trim()).not.toBe("");
    },
  );
});

describe("the docs' relative links point at files that exist", () => {
  it.each(LINK_DOCS.filter((f) => existsSync(join(ROOT, f))))("%s", (file) => {
    const missing = relativeLinks(readFileSync(join(ROOT, file), "utf8")).filter(
      (target) => !existsSync(resolve(dirname(join(ROOT, file)), target)),
    );
    expect(missing).toEqual([]);
  });
});
