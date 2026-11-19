// `pnpm match`: the ranker from the command line, for checking results by eye.
//
//   pnpm match --job h-j-analytics [--limit 10] [--vector]   builders for a stored job
//   pnpm match --builder h-ines [--limit 10]                  jobs for a builder, and openers
//   pnpm match --skills "ClickHouse!,Kafka!,dbt" [--text "..."] [--city "Berlin, DE"]
//                                                             a typed brief; "!" marks a must-have
//
// It reads data/pathfit.rl (or --store) read-only.
import { join } from "node:path";
import { parseArgs } from "node:util";
import { loadEmbedder, modelsDir } from "@pathfit/embed";
import { openReadOnly, repoRoot } from "@pathfit/relate-kit";
import { type Brief, briefFromJob, resolveBrief } from "./brief.ts";
import { reverse } from "./reverse.ts";
import { type Embed, search, vectorOnly } from "./search.ts";
import type { MatchResult, PathStep, RequirementMatch } from "./types.ts";

const { values } = parseArgs({
  options: {
    job: { type: "string" },
    builder: { type: "string" },
    skills: { type: "string" },
    text: { type: "string" },
    city: { type: "string" },
    limit: { type: "string", default: "12" },
    vector: { type: "boolean", default: false },
    paths: { type: "string", default: "3" },
    store: { type: "string" },
  },
});

const store = openReadOnly(
  values.store ?? join(repoRoot() ?? process.cwd(), "data", "pathfit.rl"),
  {
    log: { info() {}, warn() {} },
  },
);
const limit = Number(values.limit);

async function embedder(): Promise<Embed | undefined> {
  const dir = modelsDir();
  if (!dir) return undefined;
  const model = await loadEmbedder(dir);
  return async (text) => Array.from((await model.embed([text]))[0] ?? []);
}

function tier(q: RequirementMatch): string {
  if (q.tier === "missing") return "missing";
  if (q.tier === "direct") return "direct";
  return `${q.tier.replace("_", " ")} via ${q.via?.name}`;
}

function step(s: PathStep): string {
  if ("node" in s) return s.name;
  if (s.rel === "HAS_SKILL") return `-HAS_SKILL(level ${s.level}, ${s.years} y, ${s.src})->`;
  if (s.rel === "RELATED_TO") return `-RELATED_TO(${s.weight})-`;
  return `-${s.rel}->`;
}

function row(
  rank: number,
  who: string,
  r: Pick<MatchResult, "score" | "label" | "requirements" | "flags" | "nearMisses">,
) {
  const musts = r.requirements
    .filter((q) => q.must)
    .map((q) => `${q.name}: ${tier(q)}`)
    .join(", ");
  const flags = r.flags.map((f) => f.kind).join(", ");
  console.log(
    `${String(rank).padStart(3)}  ${who.padEnd(16)} ${String(r.score).padStart(3)}  ${r.label.padEnd(12)}  ${musts}${flags ? `  [${flags}]` : ""}`,
  );
  for (const n of r.nearMisses.filter((x) => x.must)) console.log(`${" ".repeat(39)}${n.text}`);
}

function paths(r: MatchResult) {
  console.log(
    `\n  ${r.rank}. ${r.builder.name} (${r.builder.id}), ${r.builder.city}, ${r.place.overlapHours ?? "?"} h overlap`,
  );
  for (const q of r.requirements) {
    const label = `${q.must ? "must" : "nice"} ${q.name}`;
    if (q.tier === "missing") {
      console.log(`    ${label.padEnd(26)} missing`);
      continue;
    }
    console.log(`    ${label.padEnd(26)} ${q.path.map(step).join(" ")}`);
    for (const e of q.evidence) {
      console.log(
        `    ${"".padEnd(26)}   ${e.kind}: ${e.title} (${e.from} to ${e.to ?? "now"}, ${e.src})`,
      );
    }
  }
}

async function forBrief(brief: Brief, heading: string, embed?: Embed) {
  const result = await search(store, brief, { limit, ...(embed ? { embed } : {}) });
  const { recall } = result;
  console.log(
    `${heading}\n${result.total} ranked from ${recall.candidates} recalled ` +
      `(skills ${recall.skills}, vector ${recall.vector}, text ${recall.text}), ${result.tookMs} ms\n`,
  );
  for (const r of result.results) row(r.rank, r.builder.id, r);
  for (const r of result.results.slice(0, Number(values.paths))) paths(r);
  if (values.vector) {
    console.log("\nVector search alone, for comparison:");
    for (const h of await vectorOnly(store, brief, 10, embed)) {
      const ranked = result.results.find((r) => r.builder.id === h.id);
      console.log(
        `${String(h.rank).padStart(3)}  ${h.id.padEnd(16)} ${h.score.toFixed(3)}  ${h.headline}${ranked ? `  (ranker: #${ranked.rank})` : ""}`,
      );
    }
  }
}

if (values.job) {
  const brief = await briefFromJob(store, values.job);
  if (!brief) throw new Error(`no job ${values.job}`);
  await forBrief(brief, `${brief.title} at ${brief.company} (${brief.job})`);
} else if (values.builder) {
  const result = await reverse(store, values.builder, { limit });
  if (!result) throw new Error(`no builder ${values.builder}`);
  const { recall } = result;
  console.log(
    `Jobs for ${result.builder.name} (${result.builder.id}), ${result.builder.city}\n` +
      `${result.total} ranked from ${recall.candidates} recalled (skills ${recall.skills}, vector ${recall.vector}), ${result.tookMs} ms\n`,
  );
  for (const r of result.results) row(r.rank, r.job.id, r);
  console.log("\nOpeners:");
  for (const o of result.openers.slice(0, 5)) console.log(`  ${o.text}`);
} else if (values.skills) {
  const requirements = values.skills.split(",").map((s) => {
    const name = s.trim();
    return name.endsWith("!") ? { skill: name.slice(0, -1), must: true } : { skill: name };
  });
  const { brief, problems } = await resolveBrief(store, {
    requirements,
    ...(values.text ? { summary: values.text } : {}),
    ...(values.city ? { location: { city: values.city } } : {}),
  });
  for (const p of problems) {
    console.log(
      `! ${p.message}${p.suggestions.length ? ` Did you mean ${p.suggestions.join(", ")}?` : ""}`,
    );
  }
  await forBrief(brief, `Typed brief: ${values.skills}`, await embedder());
} else {
  console.log("Usage: pnpm match --job <id> | --builder <id> | --skills <a!,b,c> [--text ...]");
  process.exitCode = 1;
}
