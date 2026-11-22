// P06.T01: the chat routes. A message, an answer to a card, or a resume each run the session once
// and stream Loom's events back as SSE, then `done`. Errors Loom raises before running (unknown
// session, busy, a payload that doesn't match its card) are plain HTTP errors. A dropped
// connection aborts the run and leaves the turn open; POST /run picks it up again.
import { randomUUID } from "node:crypto";
import {
  AnswerBody,
  CreateSessionBody,
  SendMessageBody,
  type ServerEvent,
} from "@pathfit/contracts";
import { seedBriefFromJob, sessionBrief } from "@pathfit/core";
import { type Loom, type RunOptions, type RunResult, readSession } from "@pathfit/loom";
import { redact } from "@pathfit/loom-openai";
import type { Context, Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { AppDeps } from "./app.ts";
import { HttpError, toApiError } from "./errors.ts";
import { listSessions, sessionView } from "./view.ts";

/** Subjects a lane acts as: builders for the builder and find-work lanes, companies for hiring. */
const SUBJECT_LABEL: Record<string, "Builder" | "Company"> = {
  builder: "Builder",
  find_work: "Builder",
  hiring: "Company",
};

export function sessionRoutes(app: Hono, deps: AppDeps): void {
  const { store, settings } = deps;

  const loom = (): Loom => {
    if (!deps.loom) throw new HttpError(503, "no_chat", "Chat isn't running on this server.");
    return deps.loom;
  };
  const provider = () => {
    const p = settings.provider();
    if (!p) {
      throw new HttpError(409, "no_key", "Add a model provider key in the settings to chat.");
    }
    return p;
  };
  /** 404 for an unknown session, 409 while this process is running it. */
  const ready = async (id: string) => {
    if ((await loom().status(id)) === "running") {
      throw new HttpError(409, "busy", "This session is already running a turn.");
    }
  };

  const stream = (c: Context, id: string, start: (options: RunOptions) => Promise<RunResult>) => {
    const p = provider();
    const secrets = settings.secrets();
    return streamSSE(c, async (sse) => {
      const controller = new AbortController();
      sse.onAbort(() => controller.abort());
      let chain = Promise.resolve();
      const write = (event: ServerEvent) => {
        const data = redact(JSON.stringify(event), secrets);
        chain = chain.then(() => sse.writeSSE({ event: event.type, data })).catch(() => {});
      };
      try {
        const result = await start({ provider: p, signal: controller.signal, onEvent: write });
        write({
          type: "done",
          session: id,
          status: result.status,
          ...(result.reason ? { reason: result.reason } : {}),
        });
      } catch (error) {
        const { body } = toApiError(error, secrets);
        deps.log.warn("run failed", { session: id, error: body.message });
        write({ type: "error", session: id, kind: body.error, message: body.message });
        write({
          type: "done",
          session: id,
          status: await loom()
            .status(id)
            .catch(() => "idle" as const),
        });
      }
      await chain;
    });
  };

  app.post("/api/sessions", async (c) => {
    const body = CreateSessionBody.parse(await c.req.json());
    const lane = loom().registry.lane(body.lane); // an unknown lane is a 400, never a fallback
    let subject = body.subject;
    if (!subject) {
      subject = `${lane.id === "hiring" ? "uc" : "u"}-${randomUUID().slice(0, 8)}`;
    } else if (!/^uc?-/.test(subject)) {
      const label = SUBJECT_LABEL[lane.id] ?? "Builder";
      const found = await store.read(
        `MATCH (n:${label} {id: $id}) RETURN count(n) AS n, collect(n.real)[0] AS real`,
        { id: subject },
      );
      if (Number(found.rows[0]?.n ?? 0) === 0) {
        throw new HttpError(404, "not_found", `No ${label.toLowerCase()} ${subject}.`);
      }
      // A real company is in the data only as someone's earlier employer (D-056); it never hires.
      if (found.rows[0]?.real === true) {
        throw new HttpError(
          400,
          "bad_request",
          `${subject} is a real company, named only as a past employer. It can't hire on Pathfit.`,
        );
      }
    }
    if (body.job !== undefined) {
      if (lane.id !== "hiring" || !body.subject) {
        throw new HttpError(
          400,
          "bad_request",
          "A job can start only a hiring chat for its company.",
        );
      }
      const owned = await store.read(
        "MATCH (:Company {id: $company})-[:POSTED]->(j:Job {id: $job}) RETURN count(j) AS n",
        { company: subject, job: body.job },
      );
      if (Number(owned.rows[0]?.n ?? 0) === 0) {
        throw new HttpError(404, "not_found", `${body.job} isn't one of ${subject}'s jobs.`);
      }
    }
    const id = await loom().createSession({ lane: lane.id, subject });
    if (body.job !== undefined) await seedBriefFromJob(store, { id, company: subject }, body.job);
    return c.json({ id, lane: lane.id, subject, ...(body.job ? { job: body.job } : {}) }, 201);
  });

  app.get("/api/sessions", async (c) =>
    c.json({ sessions: await listSessions(store, c.req.query("subject")) }),
  );

  // The brief a hiring session holds (P12), for the chat's side panel; null before there is one.
  app.get("/api/sessions/:id/brief", async (c) => {
    const id = c.req.param("id");
    await readSession(store, id);
    return c.json((await sessionBrief(store, id)) ?? { brief: null, problems: [] });
  });

  app.get("/api/sessions/:id", async (c) =>
    c.json(await sessionView(store, c.req.param("id"), loom())),
  );

  app.post("/api/sessions/:id/messages", async (c) => {
    const id = c.req.param("id");
    const { text } = SendMessageBody.parse(await c.req.json());
    provider();
    await ready(id);
    return stream(c, id, (options) => loom().send(id, text, options));
  });

  app.post("/api/sessions/:id/confirmations/:cid", async (c) => {
    const id = c.req.param("id");
    const body = AnswerBody.parse(await c.req.json());
    provider();
    await ready(id);
    await loom().answer(id, c.req.param("cid"), {
      decision: body.decision,
      ...(body.payloadHash ? { payloadHash: body.payloadHash } : {}),
    });
    return stream(c, id, (options) => loom().run(id, options));
  });

  app.post("/api/sessions/:id/run", async (c) => {
    const id = c.req.param("id");
    provider();
    await ready(id);
    return stream(c, id, (options) => loom().run(id, options));
  });

  app.post("/api/sessions/:id/cancel", async (c) => {
    const id = c.req.param("id");
    await loom().status(id);
    return c.json({ cancelled: await loom().cancel(id) });
  });
}
