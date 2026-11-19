// `pnpm chat`: a terminal client for the chat lanes, over the same HTTP API and SSE stream the UI
// uses. Start the server first (`pnpm serve`).
//
//   pnpm chat --lane builder --as h-ines        act as a seeded builder (or --as new)
//   pnpm chat --lane hiring --as h-c-fernquill  act as a seeded company
//   pnpm chat --lane find_work --as h-ines
//   pnpm chat --session <id>                    pick up an earlier session
//
// In the chat: /run resumes a stopped turn, /cancel cancels it, /key <provider> <key> sets the
// model key on the server (held in its memory only), /quit leaves. Ctrl-C stops a running turn.
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import type { ServerEvent } from "@pathfit/contracts";

const { values } = parseArgs({
  options: {
    lane: { type: "string", default: "builder" },
    as: { type: "string" },
    session: { type: "string" },
    url: { type: "string", default: process.env.PATHFIT_URL ?? "http://127.0.0.1:8787" },
  },
});
const base = values.url.replace(/\/$/, "");
const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
const bold = (s: string) => `\x1b[1m${s}\x1b[0m`;

async function api(method: string, path: string, body?: unknown) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return res;
}

async function json(method: string, path: string, body?: unknown) {
  const res = await api(method, path, body);
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) throw new Error(`${data.error}: ${data.message}`);
  return data;
}

// biome-ignore lint/suspicious/noExplicitAny: cards are loosely typed JSON
type Card = Record<string, any>;

function printCard(card: Card): void {
  switch (card.kind) {
    case "confirmation": {
      const p = card.preview as Card;
      console.log(`\n${bold(p.title ?? "Confirm?")}`);
      for (const line of p.changes ?? []) console.log(`  ${line}`);
      for (const c of p.claims ?? []) {
        const before = c.before ? ` (was level ${c.before.level}, ${c.before.years} y)` : " (new)";
        console.log(`  ${c.name}: level ${c.level}, ${c.years} y, ${c.basis}${before}`);
      }
      break;
    }
    case "results":
      console.log(dim(`\n  ${card.total} ranked (search ${card.run})`));
      for (const r of card.results) {
        const musts = r.must.map((m: Card) => `${m.name} ${m.tier}${m.via ? ` via ${m.via}` : ""}`);
        console.log(
          `  ${r.rank}. ${r.builder.name} (${r.builder.id}) ${r.label} ${r.score}  ${dim(musts.join(", "))}`,
        );
      }
      break;
    case "jobs":
      console.log(dim(`\n  ${card.total} jobs ranked`));
      for (const r of card.results) {
        console.log(
          `  ${r.rank}. ${r.job.title} at ${r.job.company} (${r.job.id}) ${r.label} ${r.score}`,
        );
      }
      for (const o of card.openers ?? []) console.log(dim(`  ${o.text}`));
      break;
    case "explanation":
      console.log(
        dim(`\n  ${card.result.builder.name}: ${card.result.label} ${card.result.score}`),
      );
      for (const q of card.result.requirements) {
        const steps = q.path.map((s: Card) => ("node" in s ? s.name : `-${s.rel}->`)).join(" ");
        console.log(dim(`  ${q.name}: ${q.tier}  ${steps}`));
      }
      break;
    default:
      console.log(dim(`  [${card.kind}] ${JSON.stringify(card).slice(0, 160)}`));
  }
}

/** Streams one run; returns the confirmation card it stopped on, if any. */
async function stream(path: string, body: unknown, signal: AbortSignal): Promise<Card | undefined> {
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) {
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    console.log(`! ${data.message ?? res.statusText}`);
    if (data.error === "no_key")
      console.log(dim("  Set one with /key openai <key> (or gemini, openrouter)."));
    return undefined;
  }
  let pending: Card | undefined;
  let buffer = "";
  let speaking = false;
  const decoder = new TextDecoder();
  for await (const chunk of res.body) {
    buffer += decoder.decode(chunk, { stream: true });
    let cut = buffer.indexOf("\n\n");
    while (cut >= 0) {
      const block = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      cut = buffer.indexOf("\n\n");
      const data = block
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trimStart())
        .join("\n");
      if (!data) continue;
      const event = JSON.parse(data) as ServerEvent;
      if (event.type === "text_delta") {
        if (!speaking) process.stdout.write("\npathfit> ");
        speaking = true;
        process.stdout.write(event.text);
        continue;
      }
      if (speaking) process.stdout.write("\n");
      speaking = false;
      if (event.type === "tool_call") console.log(dim(`  calling ${event.name}`));
      else if (event.type === "tool_done" && event.isError)
        console.log(dim(`  ${event.name}: ${event.text}`));
      else if (event.type === "card") {
        printCard(event.card as Card);
        if (event.card.kind === "confirmation") pending = event.card as Card;
      } else if (event.type === "error") console.log(`! ${event.message}`);
      else if (event.type === "done" && event.status === "open") {
        console.log(dim("  (stopped with the turn open; /run picks it up)"));
      }
    }
  }
  if (speaking) process.stdout.write("\n");
  return pending;
}

async function main() {
  let id = values.session;
  if (!id) {
    const subject = values.as && values.as !== "new" ? { subject: values.as } : {};
    const created = await json("POST", "/api/sessions", { lane: values.lane, ...subject });
    id = String(created.id);
    console.log(dim(`Session ${id}, ${created.lane} lane, as ${created.subject}.`));
  } else {
    const view = await json("GET", `/api/sessions/${id}`);
    console.log(dim(`Session ${id}, ${(view.session as Card).lane} lane, ${view.status}.`));
  }
  const settings = await json("GET", "/api/settings");
  console.log(
    dim(
      settings.hasKey
        ? `Model: ${settings.provider} ${settings.model}.`
        : "No model key yet: /key openai <key>.",
    ),
  );

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  let running: AbortController | undefined;
  process.on("SIGINT", () => {
    if (running) running.abort();
    else process.exit(0);
  });
  const run = async (path: string, body: unknown) => {
    running = new AbortController();
    try {
      let card = await stream(path, body, running.signal);
      while (card) {
        const answer = (await rl.question("Confirm? [y/N] ")).trim().toLowerCase();
        const decision = answer === "y" || answer === "yes" ? "confirm" : "reject";
        card = await stream(
          `/api/sessions/${id}/confirmations/${card.confirmationId}`,
          { decision, ...(decision === "confirm" ? { payloadHash: card.payloadHash } : {}) },
          running.signal,
        );
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") throw error;
      console.log(dim("\n  (stopped; /run picks it up)"));
    } finally {
      running = undefined;
    }
  };

  for (;;) {
    const line = (await rl.question("\nyou> ")).trim();
    if (!line) continue;
    if (line === "/quit") break;
    if (line === "/run") await run(`/api/sessions/${id}/run`, {});
    else if (line === "/cancel")
      console.log(dim(JSON.stringify(await json("POST", `/api/sessions/${id}/cancel`))));
    else if (line.startsWith("/key ")) {
      const [, provider, apiKey] = line.split(/\s+/);
      const set = await json("PUT", "/api/settings/provider", { provider, apiKey });
      console.log(dim(`Model: ${set.provider} ${set.model}.`));
    } else await run(`/api/sessions/${id}/messages`, { text: line });
  }
  rl.close();
}

main().catch((error: unknown) => {
  console.error(`! ${(error as Error).message}`);
  process.exitCode = 1;
});
