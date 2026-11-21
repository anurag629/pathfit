// P06: the HTTP app. createApp() takes everything it uses as dependencies, so tests drive it with
// app.request() against any store and a fake provider; main.ts wires the real ones. The server is
// the only Relate writer (D-008).
import {
  type ApiError,
  type ComparedHit,
  type CompareView,
  type ContextView,
  type JobView,
  LABELS,
  ProviderSettingsBody,
  type QueryText,
  type ReplayList,
  SearchBody,
  type SearchView,
} from "@pathfit/contracts";
import {
  type Brief,
  briefFromJob,
  type Embed,
  explain,
  type Label,
  loadJobParser,
  type ParsedJob,
  type Position,
  REMOTE,
  readProfile,
  resolveBrief,
  resolveSkills,
  reverse,
  SENIORITY,
  search,
  vectorOnly,
} from "@pathfit/core";
import { type Loom, readSession, type SessionInfo } from "@pathfit/loom";
import { health, namedQuery, type Store, traced } from "@pathfit/relate-kit";
import { type Context, Hono } from "hono";
import { HttpError, toApiError } from "./errors.ts";
import {
  findNodes,
  jobPost,
  jobs,
  type Layer,
  neighbourhood,
  personas,
  provenance,
} from "./explore.ts";
import type { AppLog } from "./log.ts";
import { sessionRoutes } from "./sessions.ts";
import type { ProviderSettings } from "./settings.ts";
import { listSessions, sessionView } from "./view.ts";
import { webHandler } from "./web.ts";

export interface AppDeps {
  store: Store;
  settings: ProviderSettings;
  log: AppLog;
  /** The MiniLM embedder, for typed briefs; without it the vector leg is skipped. */
  embed?: Embed;
  /** The chat engine; without it the chat routes answer 503. */
  loom?: Loom;
  /** The recorded demo session (data/demo-session.rl), opened read-only, once P11 records it. */
  replay?: Store;
  /** What the replay store is, as the replay viewer names it (default data/demo-session.rl). */
  recording?: string;
  /** The built UI (apps/web/dist); without it only the API is served. */
  webDir?: string;
}

/** A brief as the API returns it: its 384-number vector stays on the server. */
function publicBrief({ vector: _, ...brief }: Brief) {
  return brief;
}

/** A query file's leading `//` lines are its comment; the rest is the Cypher the store ran. */
export function splitComment(text: string): { comment: string; cypher: string } {
  const lines = text.split("\n");
  let i = 0;
  const comment: string[] = [];
  while (i < lines.length && /^\s*\/\//.test(lines[i] as string)) {
    const line = (lines[i] as string).replace(/^\s*\/\/\s?/, "");
    if (!/^mode:/.test(line)) comment.push(line);
    i++;
  }
  return {
    comment: comment.join(" ").replace(/\s+/g, " ").trim(),
    cypher: lines.slice(i).join("\n").trim(),
  };
}

/** Vector hits with each builder's place in the ranking by route. */
function withRouteRanks(
  vector: Awaited<ReturnType<typeof vectorOnly>>,
  positions: Record<string, Position> | undefined,
): ComparedHit[] {
  return vector.map((v) => {
    const at = positions?.[v.id];
    return { ...v, routeRank: at?.rank ?? null, label: at?.label ?? null, why: at?.why ?? null };
  });
}

function labelParam(value: string | undefined): Label | undefined {
  if (value === undefined) return undefined;
  if ((LABELS as readonly string[]).includes(value)) return value as Label;
  throw new HttpError(
    400,
    "bad_request",
    `Unknown label ${value}; use one of: ${LABELS.join(", ")}.`,
  );
}

function intParam(value: string | undefined, fallback: number, max: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? Math.min(n, max) : fallback;
}

/** A query value that must be one of a few words, or nothing. */
function oneOf<T extends string>(value: string | undefined, allowed: readonly T[], name: string) {
  if (value === undefined || value === "") return undefined;
  if ((allowed as readonly string[]).includes(value)) return value as T;
  throw new HttpError(
    400,
    "bad_request",
    `Unknown ${name} ${value}; use one of: ${allowed.join(", ")}.`,
  );
}

const MAX_JOB_TEXT = 20_000;

export function createApp(deps: AppDeps): Hono {
  const { store, settings, log } = deps;
  const app = new Hono();

  app.use(async (c, next) => {
    const started = performance.now();
    await next();
    log.info("request", {
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      ms: Math.round(performance.now() - started),
    });
  });

  app.onError((error, c) => {
    const { status, body } = toApiError(error, settings.secrets());
    if (status >= 500) log.warn("request failed", { path: c.req.path, error: body.message });
    return c.json(body, status);
  });

  app.notFound((c) =>
    c.json(
      { error: "not_found", message: `No route ${c.req.method} ${c.req.path}.` } satisfies ApiError,
      404,
    ),
  );

  // The recorded session, read-only, for the key-free replay viewer. The explorer, provenance and
  // context endpoints read it too with ?from=replay, so the replay's facts open in the explorer.
  const replay = (): Store => {
    if (!deps.replay) {
      throw new HttpError(404, "no_recording", "No recorded session yet (data/demo-session.rl).");
    }
    return deps.replay;
  };
  const storeOf = (c: Context): Store => (c.req.query("from") === "replay" ? replay() : store);

  // Health and settings ---------------------------------------------------------------------------

  app.get("/api/health", async (c) =>
    c.json({
      ok: true,
      store: await health(store),
      embedder: deps.embed !== undefined,
      chat: deps.loom !== undefined,
      provider: settings.view(),
    }),
  );

  app.get("/api/settings", (c) => c.json(settings.view()));

  app.put("/api/settings/provider", async (c) => {
    const body = ProviderSettingsBody.parse(await c.req.json());
    settings.set(body);
    log.info("provider set", { provider: body.provider });
    return c.json(settings.view());
  });

  app.delete("/api/settings/provider", (c) => {
    settings.clear();
    return c.json(settings.view());
  });

  // Key-free: personas, jobs, search, explain, the explorer (T10) ---------------------------------

  app.get("/api/personas", async (c) => c.json(await personas(store)));

  // Posts on Pathfit, newest first, with filters (P12). A skill can be a name or an alias.
  app.get("/api/jobs", async (c) => {
    const q = (name: string) => c.req.query(name)?.trim() || undefined;
    const company = q("company");
    const text = q("q");
    const city = q("city");
    const skillName = q("skill");
    let skill: string | undefined;
    if (skillName) {
      skill = (await resolveSkills(store, [skillName])).values().next().value?.key;
      if (!skill) return c.json({ jobs: [], total: 0 });
    }
    const remote = oneOf(q("remote"), REMOTE, "remote");
    const seniority = oneOf(q("seniority"), SENIORITY, "seniority");
    return c.json(
      await jobs(store, {
        ...(company ? { company } : {}),
        ...(text ? { q: text } : {}),
        ...(skill ? { skill } : {}),
        ...(city ? { city } : {}),
        ...(remote ? { remote } : {}),
        ...(seniority ? { seniority } : {}),
        limit: intParam(c.req.query("limit"), 50, 1000),
        offset: Math.min(Math.max(Number(c.req.query("offset") ?? 0) || 0, 0), 5000),
      }),
    );
  });

  // A pasted job description read without a model: the skills, place, level and pay, and a draft
  // brief the form starts from (P12).
  let parser: Promise<(text: string) => ParsedJob> | undefined;
  app.post("/api/parse-job", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { text?: unknown } | null;
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text) throw new HttpError(400, "bad_request", "Send the job description as {text}.");
    if (text.length > MAX_JOB_TEXT) {
      throw new HttpError(
        400,
        "bad_request",
        `Keep the description under ${MAX_JOB_TEXT} characters.`,
      );
    }
    parser ??= loadJobParser(store);
    return c.json((await parser)(text));
  });

  const jobBrief = async (id: string) => {
    const brief = await briefFromJob(store, id);
    if (!brief) throw new HttpError(404, "not_found", `No job ${id}.`);
    return brief;
  };

  app.post("/api/search", async (c) => {
    const body = SearchBody.parse(await c.req.json());
    const { brief, problems } = await resolveBrief(store, body.brief);
    const embed = deps.embed ? { embed: deps.embed } : {};
    const { value, queries } = await traced(async () => {
      const vector = body.compare ? await vectorOnly(store, brief, 10, deps.embed) : undefined;
      const result = await search(store, brief, {
        limit: body.limit,
        offset: body.offset,
        ...(body.label ? { label: body.label } : {}),
        ...(vector ? { ranksFor: vector.map((v) => v.id) } : {}),
        ...embed,
      });
      return { vector, result };
    });
    const { vector, result } = value;
    const view: SearchView = {
      brief: publicBrief(brief),
      problems,
      result,
      ...(vector ? { vector: withRouteRanks(vector, result.positions) } : {}),
      queries,
    };
    return c.json(view);
  });

  app.get("/api/jobs/:id/matches", async (c) => {
    const brief = await jobBrief(c.req.param("id"));
    const limit = intParam(c.req.query("limit"), 20, 200);
    const offset = Math.min(Math.max(Number(c.req.query("offset") ?? 0) || 0, 0), 1000);
    const label = labelParam(c.req.query("label"));
    const { value: result, queries } = await traced(() =>
      search(store, brief, { limit, offset, ...(label ? { label } : {}) }),
    );
    return c.json({ brief: publicBrief(brief), result, queries });
  });

  app.get("/api/jobs/:id", async (c) => {
    const id = c.req.param("id");
    const [brief, post] = await Promise.all([jobBrief(id), jobPost(store, id)]);
    if (!post) throw new HttpError(404, "not_found", `No job ${id}.`);
    const view: JobView = { brief: publicBrief(brief), post };
    return c.json(view);
  });

  app.get("/api/jobs/:id/vector", async (c) => {
    const brief = await jobBrief(c.req.param("id"));
    const k = intParam(c.req.query("k"), 10, 50);
    const { value: results, queries } = await traced(() => vectorOnly(store, brief, k));
    return c.json({ results, queries });
  });

  // Vector search's top 10 beside the ranking by route, for the comparison chart (P08).
  app.get("/api/jobs/:id/compare", async (c) => {
    const brief = await jobBrief(c.req.param("id"));
    const { value, queries } = await traced(async () => {
      const vector = await vectorOnly(store, brief, 10);
      const result = await search(store, brief, { limit: 10, ranksFor: vector.map((v) => v.id) });
      return { vector, result };
    });
    const { vector, result } = value;
    const view: CompareView = {
      brief: publicBrief(brief),
      total: result.total,
      vector: withRouteRanks(vector, result.positions),
      top: result.results.map((r) => ({
        rank: r.rank,
        id: r.builder.id,
        name: r.builder.name,
        label: r.label,
        score: r.score,
      })),
      queries,
    };
    return c.json(view);
  });

  app.get("/api/queries/:name", (c) => {
    const query = namedQuery(c.req.param("name"));
    if (!query) throw new HttpError(404, "not_found", `No query named ${c.req.param("name")}.`);
    const { comment, cypher } = splitComment(query.text);
    const view: QueryText = { name: query.name, comment, cypher, params: query.params };
    return c.json(view);
  });

  app.get("/api/builders/:id/jobs", async (c) => {
    const id = c.req.param("id");
    const result = await reverse(store, id, { limit: intParam(c.req.query("limit"), 20, 200) });
    if (!result) throw new HttpError(404, "not_found", `No builder ${id}.`);
    return c.json(result);
  });

  app.get("/api/explain", async (c) => {
    const job = c.req.query("job");
    const builder = c.req.query("builder");
    if (!job || !builder) {
      throw new HttpError(400, "bad_request", "Give both ?job= and ?builder=.");
    }
    const brief = await jobBrief(job);
    const { value: result, queries } = await traced(() => explain(store, brief, builder));
    if (!result) throw new HttpError(404, "not_found", `No builder ${builder}.`);
    return c.json({ brief: publicBrief(brief), result, queries });
  });

  app.get("/api/graph", async (c) => {
    const node = c.req.query("node");
    if (!node) throw new HttpError(400, "bad_request", "Give ?node=Label:key.");
    const layers = (c.req.query("layers") ?? "domain")
      .split(",")
      .filter((l): l is Layer => l === "domain" || l === "session" || l === "provenance");
    return c.json(
      await neighbourhood(storeOf(c), node, {
        layers,
        limit: intParam(c.req.query("limit"), 60, 500),
      }),
    );
  });

  app.get("/api/nodes", async (c) => {
    const q = c.req.query("q") ?? "";
    if (!q.trim()) throw new HttpError(400, "bad_request", "Give ?q= with a name to look for.");
    return c.json({
      query: q,
      nodes: await findNodes(storeOf(c), q, intParam(c.req.query("limit"), 8, 50)),
    });
  });

  app.get("/api/builders/:id", async (c) => {
    const profile = await readProfile(storeOf(c), c.req.param("id"));
    if (!profile) throw new HttpError(404, "not_found", `No builder ${c.req.param("id")}.`);
    return c.json(profile);
  });

  // What a lane reads before every model step (video beat 4): a session's, or a lane's for a
  // subject before any session exists. The lane's own facts function runs, with its queries traced.
  app.get("/api/context", async (c) => {
    const registry = deps.loom?.registry;
    if (!registry) throw new HttpError(503, "no_chat", "Chat isn't running on this server.");
    const from = storeOf(c);
    const id = c.req.query("session");
    let session: SessionInfo;
    if (id) session = (await readSession(from, id)).session;
    else {
      const lane = c.req.query("lane");
      if (!lane)
        throw new HttpError(400, "bad_request", "Give ?session=, or ?lane= and ?subject=.");
      const subject = c.req.query("subject");
      session = { id: "", lane, created_at: "", ...(subject ? { subject } : {}) };
    }
    const lane = registry.lane(session.lane);
    const { value: facts, queries } = await traced(
      async () => (await lane.facts?.(from, session)) ?? "",
    );
    const view: ContextView = {
      lane: lane.id,
      subject: session.subject ?? null,
      session: id ?? null,
      facts,
      queries,
    };
    return c.json(view);
  });

  app.get("/api/replay", async (c) => {
    const view: ReplayList = {
      recording: deps.recording ?? "data/demo-session.rl",
      sessions: await listSessions(replay()),
    };
    return c.json(view);
  });
  app.get("/api/replay/:id", async (c) => c.json(await sessionView(replay(), c.req.param("id"))));

  sessionRoutes(app, deps);

  app.get("/api/provenance", async (c) => {
    const src = c.req.query("src");
    if (!src) throw new HttpError(400, "bad_request", "Give ?src=, for example exec:<id>.");
    return c.json(await provenance(storeOf(c), src));
  });

  // The UI, last, so it never shadows an API route. Unknown /api paths stay JSON 404s.
  if (deps.webDir) {
    const web = webHandler(deps.webDir);
    app.get("*", (c, next) => (c.req.path.startsWith("/api/") ? next() : web(c)));
  }

  return app;
}
