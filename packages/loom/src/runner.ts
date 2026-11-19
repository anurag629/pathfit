// P05.T02, T05, T09: the runner. Durable state lives in the graph; the provider, the listener and
// the abort controller are handed in per run and never stored (engine principle 1). Every pass of
// the loop re-reads the newest turn and acts on what is stored, so a run after a crash, an answer
// or a cancel continues from the graph alone.
import { randomUUID } from "node:crypto";
import { defaultLogger, type Logger, type Store } from "@pathfit/relate-kit";
import {
  CONFIRMATION_TTL_MS,
  type ConfirmationState,
  canonicalJson,
  payloadHash,
} from "./confirm.ts";
import {
  addCalls,
  appendEntry,
  defined,
  entriesFrom,
  type FinishReason,
  type NewCall,
  query,
  readSession,
  runIn,
  type SessionInfo,
  type StoredCall,
  type StoredConfirmation,
} from "./entries.ts";
import { isLoomError, LoomError } from "./errors.ts";
import type { Card, ConfirmationCard, LoomEvent } from "./events.ts";
import { type ExecutionStatus, type ExecutionUpdate, moveExecution } from "./executions.ts";
import { defaultAssembleContext, defaultTransformToolResult, type Hooks } from "./hooks.ts";
import { srcFor } from "./provenance.ts";
import type { Prepared, ToolOutput, ToolRegistry } from "./registry.ts";
import { deriveStatus, type SessionStatus, type TurnView, viewTurn } from "./status.ts";
import type { ChatRequest, ChatResult, Provider, Usage } from "./types.ts";

export interface Limits {
  /** Model responses per turn. */
  maxSteps: number;
  modelTimeoutMs: number;
  toolTimeoutMs: number;
  confirmationTtlMs: number;
  /** Turns before the current one that the model sees. */
  historyTurns: number;
  /** Longest tool result text, in characters. */
  resultChars: number;
}

export const DEFAULT_LIMITS: Limits = {
  maxSteps: 8,
  modelTimeoutMs: 60_000,
  toolTimeoutMs: 20_000,
  confirmationTtlMs: CONFIRMATION_TTL_MS,
  historyTurns: 3,
  resultChars: 8000,
};

export interface LoomOptions {
  store: Store;
  registry: ToolRegistry;
  /** The default provider; run() and send() can pass another. */
  provider?: Provider;
  hooks?: Partial<Hooks>;
  limits?: Partial<Limits>;
  /** Id source (default: random UUIDs). */
  ids?: () => string;
  /** Clock in epoch ms (default: Date.now). */
  now?: () => number;
  log?: Logger;
}

export interface RunOptions {
  provider?: Provider;
  signal?: AbortSignal;
  onEvent?: (event: LoomEvent) => void;
}

export interface RunResult {
  status: SessionStatus;
  /** How the turn ended, when this run ended it. */
  reason?: FinishReason;
}

/** The texts the model reads for calls that didn't run normally. */
export const RESULT_TEXT = {
  cancelled: "Not run: the user cancelled the turn.",
  superseded: "Not run: the user sent a new message first.",
  supersededConfirmation: "The user sent a new message instead of answering. Nothing was saved.",
  rejectedByUser: "The user rejected this change. Nothing was saved.",
  expired: "The confirmation expired before the user answered. Nothing was saved.",
  interrupted:
    "Interrupted by a restart while it was running. It was not run again; anything it wrote is marked with its execution id.",
  closed: "Not run: the turn ended first.",
};

interface RunContext {
  signal: AbortSignal;
  emit: (event: LoomEvent) => void;
  provider: Provider | undefined;
}

type StepOutcome = "committed" | "aborted" | "error";

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

function titleFrom(text: string): string {
  const line = text.trim().split("\n")[0]?.trim() ?? "";
  return line.length > 60 ? `${line.slice(0, 57)}...` : line || "New conversation";
}

function turnUsage(turn: TurnView): Usage {
  const usage: Usage = { input: 0, output: 0 };
  for (const e of turn.entries) {
    if (e.kind !== "assistant") continue;
    usage.input += e.input ?? 0;
    usage.output += e.output ?? 0;
    if (e.cached !== undefined) usage.cached = (usage.cached ?? 0) + e.cached;
    if (e.reasoning !== undefined) usage.reasoning = (usage.reasoning ?? 0) + e.reasoning;
  }
  return usage;
}

/** Rejects when `signal` aborts, so a handler that ignores its signal can't hold up the run. */
function raceAbort<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    work.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

export function createLoom(options: LoomOptions): Loom {
  return new Loom(options);
}

export class Loom {
  readonly store: Store;
  readonly registry: ToolRegistry;
  readonly limits: Limits;
  private readonly provider: Provider | undefined;
  private readonly hooks: Hooks;
  private readonly ids: () => string;
  private readonly now: () => number;
  private readonly log: Logger;
  private readonly active = new Map<string, AbortController>();

  constructor(options: LoomOptions) {
    this.store = options.store;
    this.registry = options.registry;
    this.provider = options.provider;
    this.limits = { ...DEFAULT_LIMITS, ...options.limits };
    this.hooks = {
      assembleContext: options.hooks?.assembleContext ?? defaultAssembleContext,
      transformToolResult:
        options.hooks?.transformToolResult ?? defaultTransformToolResult(this.limits.resultChars),
      onEvent: options.hooks?.onEvent ?? (() => {}),
    };
    this.ids = options.ids ?? (() => randomUUID());
    this.now = options.now ?? (() => Date.now());
    this.log = options.log ?? defaultLogger;
  }

  private iso(offsetMs = 0): string {
    return new Date(this.now() + offsetMs).toISOString();
  }

  // Public API -----------------------------------------------------------------------------------

  async createSession(input: { lane: string; subject?: string; title?: string }): Promise<string> {
    this.registry.lane(input.lane);
    const id = this.ids();
    const props = defined({ id, ...input, created_at: this.iso() });
    await this.store.write((tx) => tx.run("CREATE (s:Session) SET s = $props", { props }));
    return id;
  }

  async status(id: string): Promise<SessionStatus> {
    const { turn } = await this.loadTurn(id);
    return deriveStatus(turn, this.iso(), this.active.has(id));
  }

  /** Starts a new turn with the user's message and runs it. An open turn is closed first. */
  send(id: string, text: string, options: RunOptions = {}): Promise<RunResult> {
    return this.withLock(id, options, async (ctx) => {
      const { session, turn } = await this.loadTurn(id);
      this.registry.lane(session.lane);
      if (turn && !turn.closed) {
        await this.closeTurn(session, turn, turn.cancelRequested ? "cancelled" : "superseded", ctx);
      }
      const title = session.title ?? titleFrom(text);
      const entryId = this.ids();
      await this.store.write(async (tx) => {
        await appendEntry(tx, id, {
          id: entryId,
          kind: "user",
          turn: (turn?.number ?? 0) + 1,
          at: this.iso(),
          text,
        });
        if (!session.title) {
          await tx.run("MATCH (s:Session {id: $id}) SET s.title = $title", { id, title });
        }
      });
      if (!session.title) ctx.emit({ type: "conversation", session: id, title });
      return this.loop(id, ctx);
    });
  }

  /** Continues the session from what the graph says: after an answer, a crash or a cancel. */
  run(id: string, options: RunOptions = {}): Promise<RunResult> {
    return this.withLock(id, options, (ctx) => this.loop(id, ctx));
  }

  /**
   * Records the user's answer to a confirmation. A confirm must carry the hash of the payload the
   * user saw; a mismatch is refused and the confirmation stays pending. Call run() next.
   */
  async answer(
    id: string,
    confirmationId: string,
    input: { decision: "confirm" | "reject"; payloadHash?: string },
  ): Promise<void> {
    if (this.active.has(id)) throw new LoomError("busy", `session ${id} is running`);
    const result = await this.store.run(query("confirmation"), { id: confirmationId });
    const f = result.rows[0]?.confirmation as unknown as StoredConfirmation | undefined;
    if (!f || f.session !== id) {
      throw new LoomError("not_pending", `no confirmation ${confirmationId} in session ${id}`);
    }
    if (f.state !== "pending") {
      throw new LoomError("not_pending", `confirmation ${confirmationId} is already ${f.state}`);
    }
    if (f.expires_at <= this.iso()) {
      throw new LoomError("not_pending", `confirmation ${confirmationId} has expired`);
    }
    if (input.decision === "confirm" && input.payloadHash !== f.payload_hash) {
      throw new LoomError(
        "payload_mismatch",
        "the confirmed payload doesn't match the stored one; nothing was applied",
      );
    }
    const state: ConfirmationState = input.decision === "confirm" ? "confirmed" : "rejected";
    const set = await this.store.write((tx) =>
      runIn(tx, "set_confirmation", { id: confirmationId, state, at: this.iso() }),
    );
    if (Number(set.rows[0]?.n ?? 0) !== 1) {
      throw new LoomError("not_pending", `confirmation ${confirmationId} was answered already`);
    }
  }

  /**
   * Stores a cancel request before anything is aborted, then aborts the running step. With no run
   * in progress, the turn is closed right away. Returns false when there was no open turn.
   */
  async cancel(
    id: string,
    options: { onEvent?: (event: LoomEvent) => void } = {},
  ): Promise<boolean> {
    const entryId = this.ids();
    const stored = await this.store.write(async (tx) => {
      const head = await tx.run(
        "MATCH (:Session {id: $id})-[:HEAD]->(h:Entry) RETURN h.kind AS kind, h.turn AS turn",
        { id },
      );
      const row = head.rows[0];
      if (!row || row.kind === "turn_finish") return false;
      if (row.kind !== "cancel_requested") {
        await appendEntry(tx, id, {
          id: entryId,
          kind: "cancel_requested",
          turn: Number(row.turn),
          at: this.iso(),
        });
      }
      return true;
    });
    if (!stored) return false;
    const controller = this.active.get(id);
    if (controller) {
      controller.abort(new LoomError("bad_state", "the turn was cancelled"));
      return true;
    }
    await this.run(id, options);
    return true;
  }

  // The loop -------------------------------------------------------------------------------------

  private async withLock<T>(
    id: string,
    options: RunOptions,
    work: (ctx: RunContext) => Promise<T>,
  ): Promise<T> {
    if (this.active.has(id)) throw new LoomError("busy", `session ${id} is already running`);
    const controller = new AbortController();
    this.active.set(id, controller);
    const listeners = [options.onEvent, this.hooks.onEvent];
    const emit = (event: LoomEvent) => {
      for (const listener of listeners) {
        try {
          listener?.(event);
        } catch (error) {
          this.log.warn("an event listener threw", { type: event.type, error: message(error) });
        }
      }
    };
    const signal = options.signal
      ? AbortSignal.any([controller.signal, options.signal])
      : controller.signal;
    try {
      return await work({ signal, emit, provider: options.provider ?? this.provider });
    } finally {
      this.active.delete(id);
    }
  }

  private async loadTurn(
    id: string,
  ): Promise<{ session: SessionInfo; turn: TurnView | undefined }> {
    const { session, turn } = await readSession(this.store, id);
    if (turn === undefined) return { session, turn: undefined };
    return { session, turn: viewTurn(turn, await entriesFrom(this.store, id, turn)) };
  }

  private async loop(id: string, ctx: RunContext): Promise<RunResult> {
    for (;;) {
      const { session, turn } = await this.loadTurn(id);
      if (!turn || turn.closed) {
        const reason = turn?.entries.at(-1)?.reason;
        return { status: "idle", ...(reason ? { reason } : {}) };
      }
      if (turn.cancelRequested) return this.finishTurn(session, turn, "cancelled", ctx);
      if (await this.settle(session, turn, ctx)) continue;

      const last = turn.entries.at(-1);
      if (last?.kind === "assistant" && last.calls.length === 0) {
        return this.finishTurn(session, turn, "end", ctx);
      }
      // Aborted from outside (a closed connection) without a stored cancel: stop, leave it open.
      if (ctx.signal.aborted) return { status: "open" };

      const next = turn.open[0];
      if (next) {
        if (next.confirmation?.state === "pending") return { status: "blocked" };
        await this.executeCall(session, turn, next, ctx);
        continue;
      }
      if (turn.steps >= this.limits.maxSteps) {
        return this.finishTurn(session, turn, "max_steps", ctx);
      }
      const outcome = await this.modelStep(session, turn, ctx);
      if (outcome === "error") return { status: "idle", reason: "error" };
    }
  }

  private async finishTurn(
    session: SessionInfo,
    turn: TurnView,
    reason: FinishReason,
    ctx: RunContext,
  ): Promise<RunResult> {
    await this.closeTurn(session, turn, reason, ctx);
    return { status: "idle", reason };
  }

  /** Acts on what a crash, an answer or the clock left behind. True if anything changed. */
  private async settle(session: SessionInfo, turn: TurnView, ctx: RunContext): Promise<boolean> {
    let changed = false;
    for (const c of turn.open) {
      const f = c.confirmation;
      if (c.execution.status === "running") {
        await this.finish(session, c, "interrupted", RESULT_TEXT.interrupted, ctx);
      } else if (f?.state === "pending" && f.expires_at <= this.iso()) {
        await this.finish(session, c, "rejected", RESULT_TEXT.expired, ctx, "expired");
      } else if (f?.state === "rejected") {
        await this.finish(session, c, "rejected", RESULT_TEXT.rejectedByUser, ctx);
      } else if (f?.state === "confirmed") {
        await this.applyConfirmed(session, c, f, ctx);
      } else {
        continue;
      }
      changed = true;
    }
    return changed;
  }

  /** Moves a call to a final state with an error text the model reads, and reports it. */
  private async finish(
    session: SessionInfo,
    c: StoredCall,
    to: ExecutionStatus,
    text: string,
    ctx: RunContext,
    confirmation?: ConfirmationState,
  ): Promise<void> {
    const at = this.iso();
    await this.store.write(async (tx) => {
      if (confirmation && c.confirmation) {
        await runIn(tx, "set_confirmation", { id: c.confirmation.id, state: confirmation, at });
      }
      await moveExecution(tx, c.execution.id, to, {
        result_text: text,
        is_error: true,
        finished_at: at,
      });
    });
    this.done(session, c, to, text, true, ctx);
  }

  private done(
    session: SessionInfo,
    c: StoredCall,
    status: ExecutionStatus,
    text: string,
    isError: boolean,
    ctx: RunContext,
  ): void {
    ctx.emit({
      type: "tool_done",
      session: session.id,
      callId: c.call.id,
      name: c.call.name,
      status,
      text,
      isError,
    });
  }

  private async closeTurn(
    session: SessionInfo,
    turn: TurnView,
    reason: FinishReason,
    ctx: RunContext,
    error?: string,
  ): Promise<void> {
    const at = this.iso();
    const changes = turn.open.map((c) => {
      const pendingConfirmation = c.confirmation?.state === "pending";
      if (c.execution.status === "running") {
        return { c, to: "interrupted" as const, text: RESULT_TEXT.interrupted };
      }
      if (reason === "superseded") {
        return pendingConfirmation
          ? {
              c,
              to: "rejected" as const,
              text: RESULT_TEXT.supersededConfirmation,
              confirmation: "superseded" as const,
            }
          : { c, to: "cancelled" as const, text: RESULT_TEXT.superseded };
      }
      const text = reason === "cancelled" ? RESULT_TEXT.cancelled : RESULT_TEXT.closed;
      return pendingConfirmation
        ? { c, to: "cancelled" as const, text, confirmation: "cancelled" as const }
        : { c, to: "cancelled" as const, text };
    });
    const entryId = this.ids();
    await this.store.write(async (tx) => {
      for (const change of changes) {
        if (change.confirmation && change.c.confirmation) {
          await runIn(tx, "set_confirmation", {
            id: change.c.confirmation.id,
            state: change.confirmation,
            at,
          });
        }
        const update: ExecutionUpdate = {
          result_text: change.text,
          is_error: true,
          finished_at: at,
        };
        await moveExecution(tx, change.c.execution.id, change.to, update);
      }
      await appendEntry(tx, session.id, {
        id: entryId,
        kind: "turn_finish",
        turn: turn.number,
        at,
        reason,
        error,
      });
    });
    for (const change of changes) this.done(session, change.c, change.to, change.text, true, ctx);
    ctx.emit({
      type: "turn_end",
      session: session.id,
      turn: turn.number,
      reason,
      usage: turnUsage(turn),
    });
  }

  // Tool calls -----------------------------------------------------------------------------------

  private async executeCall(
    session: SessionInfo,
    _turn: TurnView,
    c: StoredCall,
    ctx: RunContext,
  ): Promise<void> {
    const decision = this.registry.decide(session.lane, c.call.name, c.call.args_json);
    if ("reason" in decision) {
      await this.finish(session, c, "rejected", decision.reason, ctx);
      return;
    }
    const { tool, args } = decision;
    const execId = c.execution.id;

    if (tool.kind === "confirm") {
      let prepared: Prepared<unknown>;
      try {
        prepared = await tool.prepare(args, { store: this.store, session, signal: ctx.signal });
      } catch (error) {
        prepared = { error: `The change couldn't be prepared: ${message(error)}` };
      }
      if ("error" in prepared) {
        await this.finish(session, c, "rejected", prepared.error, ctx);
        return;
      }
      const card: ConfirmationCard = {
        kind: "confirmation",
        confirmationId: this.ids(),
        payloadHash: payloadHash(prepared.payload),
        tool: tool.name,
        preview: prepared.preview ?? null,
        expiresAt: this.iso(this.limits.confirmationTtlMs),
      };
      const props = {
        id: card.confirmationId,
        session: session.id,
        state: "pending",
        tool: tool.name,
        payload_json: canonicalJson(prepared.payload),
        payload_hash: card.payloadHash,
        preview_json: JSON.stringify(card.preview),
        created_at: this.iso(),
        expires_at: card.expiresAt,
      };
      await this.store.write((tx) =>
        runIn(tx, "create_confirmation", { execution: execId, props }),
      );
      ctx.emit({ type: "card", session: session.id, callId: c.call.id, card });
      return;
    }

    // Commit before acting (engine principle 3): a crash from here on reloads as interrupted.
    await this.store.write((tx) =>
      moveExecution(tx, execId, "running", { started_at: this.iso() }),
    );
    const cards: Card[] = [];
    const timeout = AbortSignal.timeout(this.limits.toolTimeoutMs);
    const signal = AbortSignal.any([ctx.signal, timeout]);
    let output: ToolOutput;
    try {
      output = await raceAbort(
        Promise.resolve(
          tool.execute(args, {
            store: this.store,
            session,
            execId,
            src: srcFor(execId),
            signal,
            card: (card) => cards.push(card),
          }),
        ),
        signal,
      );
    } catch (error) {
      const why = timeout.aborted
        ? `it timed out after ${this.limits.toolTimeoutMs} ms`
        : ctx.signal.aborted
          ? "the turn was cancelled while it ran"
          : message(error);
      const text = `The tool failed: ${why}.`;
      await this.store.write((tx) =>
        moveExecution(tx, execId, "failed", {
          result_text: text,
          is_error: true,
          error: why,
          finished_at: this.iso(),
        }),
      );
      this.done(session, c, "failed", text, true, ctx);
      return;
    }
    const text = this.hooks.transformToolResult(output, { name: tool.name, args });
    const isError = output.isError ?? false;
    await this.store.write((tx) =>
      moveExecution(tx, execId, "completed", {
        result_text: text,
        is_error: isError,
        finished_at: this.iso(),
        ...(cards.length > 0 ? { cards_json: JSON.stringify(cards) } : {}),
      }),
    );
    for (const card of cards)
      ctx.emit({ type: "card", session: session.id, callId: c.call.id, card });
    this.done(session, c, "completed", text, isError, ctx);
  }

  /**
   * Applies exactly the stored payload. `running` is committed first; the domain writes and
   * `completed` then land in one transaction, so a crash leaves either all of it or none.
   */
  private async applyConfirmed(
    session: SessionInfo,
    c: StoredCall,
    f: StoredConfirmation,
    ctx: RunContext,
  ): Promise<void> {
    const tool = this.registry.tool(c.call.name);
    if (tool?.kind !== "confirm") {
      await this.finish(session, c, "rejected", `The tool ${c.call.name} no longer exists.`, ctx);
      return;
    }
    const payload: unknown = JSON.parse(f.payload_json);
    if (payloadHash(payload) !== f.payload_hash) {
      await this.finish(
        session,
        c,
        "rejected",
        "The stored change was altered; nothing was saved.",
        ctx,
      );
      return;
    }
    const execId = c.execution.id;
    await this.store.write((tx) =>
      moveExecution(tx, execId, "running", { started_at: this.iso() }),
    );
    let cards: Card[] = [];
    try {
      const { text, isError } = await this.store.write(async (tx) => {
        cards = [];
        const output = await tool.apply(payload, {
          tx,
          session,
          execId,
          src: srcFor(execId),
          card: (card) => cards.push(card),
        });
        const text = this.hooks.transformToolResult(output, { name: tool.name, args: payload });
        const isError = output.isError ?? false;
        await moveExecution(tx, execId, "completed", {
          result_text: text,
          is_error: isError,
          finished_at: this.iso(),
          ...(cards.length > 0 ? { cards_json: JSON.stringify(cards) } : {}),
        });
        return { text, isError };
      });
      for (const card of cards) {
        ctx.emit({ type: "card", session: session.id, callId: c.call.id, card });
      }
      this.done(session, c, "completed", text, isError, ctx);
    } catch (error) {
      const why = message(error);
      const text = `The change couldn't be saved: ${why}.`;
      await this.store.write((tx) =>
        moveExecution(tx, execId, "failed", {
          result_text: text,
          is_error: true,
          error: why,
          finished_at: this.iso(),
        }),
      );
      this.done(session, c, "failed", text, true, ctx);
    }
  }

  // Model steps ----------------------------------------------------------------------------------

  private async modelStep(
    session: SessionInfo,
    turn: TurnView,
    ctx: RunContext,
  ): Promise<StepOutcome> {
    const provider = ctx.provider;
    if (!provider) {
      throw new LoomError("bad_state", "no model provider: pass one to createLoom() or run()");
    }
    const lane = this.registry.lane(session.lane);
    const from = Math.max(1, turn.number - this.limits.historyTurns);
    const entries = await entriesFrom(this.store, session.id, from);
    const context = await this.hooks.assembleContext({
      store: this.store,
      session,
      lane,
      entries,
      provider,
    });
    const specs = this.registry.specs(lane.id);
    const request: ChatRequest = {
      messages: [{ role: "system", content: context.system }, ...context.messages],
      ...(specs.length > 0 ? { tools: specs } : {}),
    };

    const timeout = AbortSignal.timeout(this.limits.modelTimeoutMs);
    const signal = AbortSignal.any([ctx.signal, timeout]);
    const started = performance.now();
    let result: ChatResult;
    try {
      const stream = provider.stream(request, signal);
      for (;;) {
        const next = await stream.next();
        if (next.done) {
          result = next.value;
          break;
        }
        if (next.value.type === "text") {
          ctx.emit({ type: "text_delta", session: session.id, text: next.value.text });
        }
      }
    } catch (error) {
      // Nothing partial is stored (engine principle 4). A cancel is read on the next pass.
      if (ctx.signal.aborted) return "aborted";
      const kind = timeout.aborted
        ? "timeout"
        : isLoomError(error, "provider")
          ? (error.provider?.kind ?? "server")
          : "server";
      const why = timeout.aborted
        ? `the model didn't answer within ${this.limits.modelTimeoutMs} ms`
        : message(error);
      ctx.emit({ type: "error", session: session.id, kind, message: why });
      await this.closeTurn(session, turn, "error", ctx, `${kind}: ${why}`);
      return "error";
    }

    const entryId = this.ids();
    const calls: NewCall[] = result.toolCalls.map((call, order) => ({
      order,
      call: {
        id: this.ids(),
        provider_id: call.id,
        name: call.name,
        args_json: call.argumentsJson,
        ...(call.extra ? { extra_json: JSON.stringify(call.extra) } : {}),
      },
      execution: { id: this.ids(), session: session.id, turn: turn.number, status: "pending" },
    }));
    const usage = result.usage;
    await this.store.write(async (tx) => {
      await appendEntry(tx, session.id, {
        id: entryId,
        kind: "assistant",
        turn: turn.number,
        at: this.iso(),
        text: result.text,
        provider: provider.id,
        model: result.model || provider.model,
        stop: result.stop,
        input: usage?.input,
        output: usage?.output,
        cached: usage?.cached,
        reasoning: usage?.reasoning,
        ms: Math.round(performance.now() - started),
        extra_json: result.extra ? JSON.stringify(result.extra) : undefined,
      });
      await addCalls(tx, entryId, calls);
    });
    for (const c of calls) {
      let args: unknown = c.call.args_json;
      try {
        args = JSON.parse(c.call.args_json);
      } catch {
        // Shown as the raw string; the registry rejects it when the call runs.
      }
      ctx.emit({
        type: "tool_call",
        session: session.id,
        callId: c.call.id,
        name: c.call.name,
        args,
      });
    }
    return "committed";
  }
}
