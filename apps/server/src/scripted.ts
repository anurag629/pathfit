// `pnpm serve:scripted`: the server with a scripted model, for UI tests and development. It boots
// a throwaway copy of data/pathfit.rl, so nothing it writes outlives the process, and starts with
// no key: any key pasted in Settings selects the script. The script plays the hero scenes
// (D-034): Inês adds her ad events pipeline, Fernquill searches for job A and asks about Inês,
// and Inês looks for work. In hiring, a pasted job description is read, put into the brief and
// searched, and a chat started from a posted job searches with it (P12). It never calls a real
// provider. A message with "slow" streams for a
// while (for Stop), and "fail with auth" (or rate_limit, server, network, bad_request) makes the
// provider fail on cue. The replay reads this same throwaway
// store, so the replay viewer can be built and tested before P11 records the real session.
//
//   PATHFIT_PORT  port (default 8788, so it can run beside `pnpm serve`)
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { createRegistry, DDL, RUNTIME_DDL, SCHEMA_VERSION } from "@pathfit/core";
import {
  type ChatRequest,
  type ChatResult,
  createLoom,
  LOOM_DDL,
  LoomError,
  type ProviderErrorKind,
} from "@pathfit/loom";
import { callTools, fakeProvider, reply } from "@pathfit/loom/fake-provider";
import { bootStore, installShutdown, repoRoot } from "@pathfit/relate-kit";
import { createApp } from "./app.ts";
import { createLog } from "./log.ts";
import { ProviderSettings } from "./settings.ts";

const INES_PROJECT = {
  title: "Ad events pipeline",
  description: "Go services push ad events through Kafka into ClickHouse.",
  from: "2025-03",
  to: null,
  skills: ["Go", "Kafka", "ClickHouse"],
};

let step = 0;

/** One model step, decided from the lane's tools and the last message. */
function scriptedStep(request: ChatRequest): ChatResult {
  step++;
  const tools = new Set((request.tools ?? []).map((t) => t.name));
  const last = request.messages.at(-1);
  const system = request.messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n");
  const lane = tools.has("propose_profile_changes")
    ? "builder"
    : tools.has("search_candidates")
      ? "hiring"
      : "find_work";

  if (last?.role === "tool") {
    const said = last.content;
    if (/nothing was saved|rejected|not run/i.test(said)) return reply("Okay, nothing was saved.");
    if (lane === "builder") return reply("Saved. What else have you built with Kafka?");
    if (lane === "hiring") {
      // After reading a pasted job description: put its draft into the brief, then search.
      const draft = /^Draft brief \([^)]*\): (\{.*\})$/m.exec(said)?.[1];
      if (draft) {
        const brief = JSON.parse(draft) as Record<string, unknown>;
        return callTools(
          [
            ["update_brief", { ...brief, summary: "A role from a pasted job description." }],
            ["search_candidates", { limit: 5 }],
          ],
          { step },
        );
      }
      return /^Search /m.test(said)
        ? reply("That's the ranking for the brief. Ask why anyone ranks where they do.")
        : reply("Those are the routes, with the project behind each fact and where it came from.");
    }
    return /^Applied/m.test(said)
      ? reply("Applied. The company sees your fit as it stands today.")
      : reply("Those are the jobs that fit, best first, and the skills one step away.");
  }

  const text = last?.role === "user" ? last.content : "";
  // "fail with auth" (or rate_limit, server, network, bad_request): the provider fails on cue, to
  // test how the chat shows it (P08.AC3).
  const fail = /\bfail with (auth|rate_limit|server|network|bad_request)\b/i.exec(text)?.[1];
  if (fail) {
    const kind = fail.toLowerCase() as ProviderErrorKind;
    throw new LoomError("provider", `${kind}: the scripted provider failed on cue`, {
      kind,
      status: kind === "auth" ? 401 : kind === "rate_limit" ? 429 : 500,
      retryable: kind !== "auth" && kind !== "bad_request",
      message: "the scripted provider failed on cue",
    });
  }
  // A long answer that streams for several seconds, to test Stop and picking the turn back up.
  if (/\bslow\b/i.test(text)) {
    return reply(
      Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of a slow scripted answer.`).join("\n"),
    );
  }
  if (lane === "builder") {
    return /pipeline|kafka|clickhouse/i.test(text)
      ? callTools([["propose_profile_changes", { projects: [INES_PROJECT] }]], { step })
      : reply("This is the scripted model. Tell it about the ad events pipeline to see a card.");
  }
  if (lane === "hiring") {
    if (/why|explain/i.test(text)) {
      const builder = /in[eê]s/i.test(text) ? "h-ines" : "h-joris";
      return callTools([["explain_candidate", { builder }]], { step });
    }
    // A pasted job description: several lines, or a requirements heading.
    if (text.length > 160 && (/\n.*\n/.test(text) || /requirements|must[- ]have/i.test(text))) {
      return callTools([["parse_job_description", { text }]], { step });
    }
    // A chat started from a posted job already has its brief.
    if (/^The brief is for job /m.test(system)) {
      return callTools([["search_candidates", { limit: 5 }]], { step });
    }
    const job = /\bh-j-[\w-]+/.exec(system)?.[0] ?? "h-j-analytics";
    return callTools(
      [
        ["update_brief", { fromJob: job }],
        ["search_candidates", { limit: 5 }],
      ],
      { step },
    );
  }
  return /apply/i.test(text)
    ? callTools([["apply_to_job", { job: "h-j-analytics" }]], { step })
    : callTools([["find_jobs", { limit: 5 }]], { step });
}

const root = repoRoot() ?? process.cwd();
const settings = new ProviderSettings(() =>
  fakeProvider(
    Array.from({ length: 10_000 }, () => scriptedStep),
    {
      model: "scripted",
      chunkSize: 6,
      delayMs: 20,
    },
  ),
);
const log = createLog({ secrets: () => settings.secrets() });
const { store } = await bootStore({
  seed: join(root, "data", "pathfit.rl"),
  store: join(mkdtempSync(join(tmpdir(), "pathfit-scripted-")), "store"),
  ddl: [...DDL, ...LOOM_DDL, ...RUNTIME_DDL],
  schemaVersion: SCHEMA_VERSION,
  log,
});
const loom = createLoom({ store, registry: createRegistry(), log });
const app = createApp({
  store,
  settings,
  log,
  loom,
  replay: store,
  recording: "this scripted server's store",
  webDir: process.env.PATHFIT_WEB ?? join(root, "apps", "web", "dist"),
});
const port = Number(process.env.PATHFIT_PORT ?? 8788);
const server = serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, (info) =>
  log.info("listening with a scripted model", { url: `http://127.0.0.1:${info.port}` }),
);
installShutdown(
  [
    { name: "http", close: () => new Promise<void>((resolve) => server.close(() => resolve())) },
    { name: "store", close: () => store.close(5000) },
  ],
  { log },
);
