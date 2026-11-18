// P01.T09, checks against the running sidecar (see compose.yaml). Exits 1 if any check fails.
const AUTH = `Basic ${Buffer.from("spike:local-only-spike-password").toString("base64")}`;
const HTTP = process.env.SIDECAR_HTTP ?? "http://127.0.0.1:17474";
const MCP = process.env.SIDECAR_MCP ?? "http://127.0.0.1:17475/mcp";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function query(statement, contentType = "application/json") {
  const response = await fetch(`${HTTP}/db/neo4j/query/v2`, {
    method: "POST",
    headers: { authorization: AUTH, "content-type": contentType, accept: "application/json" },
    body: JSON.stringify({ statement }),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

async function mcp(message, session) {
  const response = await fetch(MCP, {
    method: "POST",
    headers: {
      authorization: AUTH,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(session ? { "mcp-session-id": session } : {}),
    },
    body: JSON.stringify(message),
  });
  const text = await response.text();
  const json = text.trim().startsWith("{")
    ? JSON.parse(text)
    : JSON.parse(
        text
          .split("\n")
          .find((l) => l.startsWith("data:"))
          ?.slice(5) ?? "null",
      );
  return { status: response.status, session: response.headers.get("mcp-session-id"), json };
}

for (let i = 0; i < 120; i++) {
  if ((await fetch(`${HTTP}/`).catch(() => null))?.ok) break;
  await sleep(500);
}

const count = async () =>
  (await query("MATCH (t:Tick) RETURN count(t) AS n")).body?.data?.values?.[0]?.[0];
const before = await count();
await sleep(3000);
const after = await count();
const write = await query("CREATE (:Nope)");
const browserType = await query("RETURN 1 AS ok", "application/vnd.neo4j.query");
const init = await mcp({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "pathfit-spike", version: "0" },
  },
});
const list = await mcp({ jsonrpc: "2.0", id: 2, method: "tools/list" }, init.session);
const tools = (list.json?.result?.tools ?? []).map((t) => t.name).sort();

const results = {
  countBefore: before,
  countAfter3s: after,
  followsCommits: typeof before === "number" && after > before,
  writeStatus: write.status,
  writeRefused: write.status >= 400 || Boolean(write.body?.errors?.length),
  writeError: write.body?.errors?.[0]?.code ?? null,
  browserContentTypeStatus: browserType.status,
  mcpInitStatus: init.status,
  mcpTools: tools,
};
console.log(JSON.stringify(results, null, 2));
const ok =
  results.followsCommits &&
  results.writeRefused &&
  browserType.status === 200 &&
  tools.includes("get_schema") &&
  tools.includes("read_cypher") &&
  !tools.includes("write_cypher");
process.exit(ok ? 0 : 1);
