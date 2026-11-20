#!/usr/bin/env node
// P09.T06: checks a running Pathfit server the way a judge would use it, with no key. No
// dependencies, so CI runs it straight against the container.
//
//   node tools/docker/smoke.mjs                  check http://127.0.0.1:8787 (or $PATHFIT_URL)
//   node tools/docker/smoke.mjs --no-key         also check that no key is held and chat asks for one
//   node tools/docker/smoke.mjs --write          also create a chat session (writes to the store)
//   node tools/docker/smoke.mjs --expect-fresh   check the store has no sessions: a reset worked
//   node tools/docker/smoke.mjs --wait 120       wait up to 120 s for the server first
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const base = (option("--url", process.env.PATHFIT_URL) ?? "http://127.0.0.1:8787").replace(
  /\/$/,
  "",
);
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const manifest = JSON.parse(readFileSync(join(root, "data", "pathfit.json"), "utf8"));

async function call(method, path, body) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, body: json };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const checks = [];
const check = (name, fn) => checks.push({ name, fn });

check("the UI: the start page, its script, and a screen's deep link", async () => {
  const page = await fetch(`${base}/`);
  const html = await page.text();
  assert(page.status === 200, `/ answered ${page.status}`);
  assert(/text\/html/.test(page.headers.get("content-type") ?? ""), "/ isn't HTML");
  assert(html.includes('id="root"'), "/ has no #root: is the UI built into the image?");
  const script = /src="(\/assets\/[^"]+\.js)"/.exec(html)?.[1];
  assert(script, "/ names no script");
  const js = await fetch(`${base}${script}`);
  assert(js.status === 200, `${script} answered ${js.status}`);
  assert(/javascript/.test(js.headers.get("content-type") ?? ""), `${script} isn't JavaScript`);
  await js.arrayBuffer();
  const deep = await fetch(`${base}/explorer?node=Builder:h-ines`);
  assert(
    deep.status === 200 && (await deep.text()).includes('id="root"'),
    "/explorer isn't the app",
  );
  const api = await call("GET", "/api/nope");
  assert(api.status === 404 && api.body.error === "not_found", "an unknown API path isn't JSON");
  return `${script} served`;
});

check("health: the committed store, the model and chat are up", async () => {
  const { status, body } = await call("GET", "/api/health");
  assert(status === 200 && body.ok, `health answered ${status}`);
  const builders = body.store.labels.Builder;
  assert(
    builders >= manifest.counts.labels.Builder,
    `${builders} builders, expected ${manifest.counts.labels.Builder}`,
  );
  assert(body.embedder === true, "the embedding model isn't loaded");
  assert(body.chat === true, "chat isn't running");
  if (flag("--no-key")) assert(body.provider.hasKey === false, "a key is held");
  return `${builders} builders`;
});

check("a stored job's matches come with paths", async () => {
  const { status, body } = await call("GET", "/api/jobs/h-j-analytics/matches?limit=5");
  assert(status === 200, `matches answered ${status}`);
  const [top] = body.result.results;
  assert(body.result.results.length === 5, "fewer than 5 results");
  const met = top.requirements.find((r) => r.must && r.tier !== "missing");
  assert(
    met?.path?.[0]?.node === "Builder" && met.path.at(-1).node === "Skill",
    "no path from builder to skill",
  );
  return `#1 ${top.builder.id} (${top.label}), ${body.result.tookMs} ms`;
});

check("vector search alone, for the comparison", async () => {
  const { body } = await call("GET", "/api/jobs/h-j-analytics/vector");
  assert(body.results?.[0]?.id === "h-lena", `vector #1 is ${body.results?.[0]?.id}`);
  return "#1 h-lena (the Postgres-only decoy)";
});

check("a typed search resolves names and embeds the text", async () => {
  const { status, body } = await call("POST", "/api/search", {
    brief: {
      title: "Senior Data Engineer",
      summary: "Streaming analytics on ClickHouse and Kafka.",
      requirements: [
        { skill: "ClickHouse", must: true },
        { skill: "Kafka", must: true },
      ],
    },
    limit: 3,
    compare: true,
  });
  assert(status === 200, `search answered ${status}`);
  assert(body.result.results.length === 3, "no results");
  assert(body.vector?.length === 10, "no vector comparison: is the model in the image?");
  return `${body.result.total} ranked`;
});

check("the explorer and provenance", async () => {
  const graph = await call("GET", "/api/graph?node=Builder:h-ines&layers=domain,provenance");
  assert(graph.status === 200 && graph.body.nodes.length > 5, "no neighbourhood");
  const prov = await call("GET", "/api/provenance?src=seed:personas");
  assert(prov.status === 200 && prov.body.nodes.length > 50, "no provenance");
  return `${graph.body.nodes.length} nodes around h-ines`;
});

if (flag("--write")) {
  check("a chat session is created; with no key, chat asks for one", async () => {
    const created = await call("POST", "/api/sessions", { lane: "builder", subject: "h-ines" });
    assert(created.status === 201, `session answered ${created.status}`);
    if (flag("--no-key")) {
      const sent = await call("POST", `/api/sessions/${created.body.id}/messages`, { text: "hi" });
      assert(
        sent.status === 409 && sent.body.error === "no_key",
        `message answered ${sent.status}`,
      );
    }
    return created.body.id;
  });
}

if (flag("--expect-fresh")) {
  check("the store is fresh: no chat sessions", async () => {
    const { body } = await call("GET", "/api/sessions");
    assert(body.sessions.length === 0, `${body.sessions.length} sessions survived the reset`);
    return "0 sessions";
  });
}

const wait = Number(option("--wait", "0"));
const deadline = Date.now() + wait * 1000;
for (;;) {
  const ok = await fetch(`${base}/api/health`).then(
    (r) => r.ok,
    () => false,
  );
  if (ok || Date.now() >= deadline) break;
  await new Promise((r) => setTimeout(r, 1000));
}

let failed = 0;
const started = performance.now();
for (const { name, fn } of checks) {
  const t = performance.now();
  try {
    const note = await fn();
    console.log(`ok    ${name}: ${note} (${Math.round(performance.now() - t)} ms)`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}: ${error.message}`);
  }
}
console.log(
  `${checks.length - failed}/${checks.length} checks passed against ${base} in ${Math.round(performance.now() - started)} ms`,
);
process.exitCode = failed > 0 ? 1 : 0;
