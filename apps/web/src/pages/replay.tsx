// P08.T09: the replay. It steps through the recorded session (data/demo-session.rl, read-only)
// with the facts each step wrote, so a judge with no key sees what the chat did. Nothing here
// calls a model or writes to the graph.
//
//   ?session=id&step=n   a session at a step (default: the first session, step 1)
//   ?exec=exec:<id>      the step whose tool wrote that fact (a chat on this server opens the chat)
import type { ProvenanceView, ReplayList, SessionView } from "@pathfit/contracts";
import { type ReactNode, useEffect, useId, useMemo } from "react";
import { useApi } from "../api.ts";
import { LANE_INFO, laneOf, subjectName } from "../chat/lanes.ts";
import { type ChatCall, type ChatItem, fromView } from "../chat/model.ts";
import { Thread } from "../chat/thread.tsx";
import { ChatTurn } from "../ds/chat.tsx";
import { Notice } from "../ds/notice.tsx";
import { Button } from "../ds/parts.tsx";
import { nameOf, span } from "../explorer/graph.ts";
import {
  executionOf,
  itemsAt,
  type ReplayStep,
  stepLine,
  stepOfExecution,
  stepsOf,
} from "../replay/steps.ts";
import { Link, navigate, useLocation } from "../router.tsx";
import { explorerHref } from "./explorer.tsx";

function replayHref(session: string, step?: number): string {
  return `/replay?session=${encodeURIComponent(session)}${step ? `&step=${step}` : ""}`;
}

const STEP_NAME: Record<ReplayStep["kind"], string> = {
  user: "user",
  reply: "reply",
  tool: "tool",
  card: "card",
  note: "note",
};

/** `?exec=`: find the recorded turn behind a fact, or the chat on this server that wrote it. */
function ExecLookup({ exec }: { exec: string }) {
  const src = encodeURIComponent(exec);
  const recorded = useApi<ProvenanceView>(`/api/provenance?src=${src}&from=replay`);
  const notRecorded =
    recorded.state === "error" || (recorded.state === "ready" && recorded.data.origin === null);
  const live = useApi<ProvenanceView>(notRecorded ? `/api/provenance?src=${src}` : null);
  useEffect(() => {
    if (recorded.state === "ready" && recorded.data.origin) {
      const params = new URLSearchParams({ session: recorded.data.origin.session, exec });
      navigate(`/replay?${params.toString()}`, { replace: true });
    } else if (live.state === "ready" && live.data.origin) {
      navigate(`/chat/${live.data.origin.session}`, { replace: true });
    }
  }, [recorded, live, exec]);
  if (notRecorded && live.state === "ready" && !live.data.origin) {
    return (
      <Notice kind="empty" title="No chat turn wrote that fact">
        <p className="pf-notice__hint">
          It is seed data, or its chat isn't in the recording.{" "}
          <Link to="/replay">Open the replay</Link>
        </p>
      </Notice>
    );
  }
  return <Notice kind="loading" title="Finding the turn that wrote it" />;
}

/** The facts one step wrote, read back by its `src`. */
function StepFacts(props: { call: ChatCall; explorer: string }) {
  const src = `exec:${props.call.executionId ?? ""}`;
  const facts = useApi<ProvenanceView>(
    `/api/provenance?src=${encodeURIComponent(src)}&from=replay`,
  );
  if (facts.state === "loading") return <Notice kind="loading" title="Reading the facts" />;
  if (facts.state === "error") return <Notice kind="error" code={facts.error.code} />;
  const { nodes, relationships } = facts.data;
  if (nodes.length === 0 && relationships.length === 0) {
    return (
      <p className="replay-facts__none">
        {props.call.confirmation && props.call.confirmation.state !== "confirmed"
          ? "Nothing. The card wasn't confirmed, so nothing was written."
          : "Nothing in the graph carries this step's source."}
      </p>
    );
  }
  const preview = (props.call.confirmation?.preview ?? {}) as {
    claims?: { name: string; before: unknown }[];
  };
  const fresh = new Set((preview.claims ?? []).filter((c) => c.before === null).map((c) => c.name));
  // A project's or role's tools fold into the line that adds it.
  const tools = (target: string) =>
    relationships
      .filter((r) => (r.type === "USES" || r.type === "USED") && r.from === target)
      .map((r) => r.toName);
  const folded = new Set(
    relationships.filter((r) => r.type === "BUILT" || r.type === "WORKED_AS").map((r) => r.to),
  );
  const lines: { key: string; head: ReactNode; sub: string }[] = [];
  for (const n of nodes) {
    if (folded.has(n.id)) continue;
    lines.push({
      key: n.id,
      head: (
        <>
          <strong>{nameOf(n)}</strong> <code className="replay-facts__type">{n.label}</code>
        </>
      ),
      sub: span(n.props.from, n.props.to) ?? "",
    });
  }
  // A search run's ranking reads best first.
  const rank = (r: (typeof relationships)[number]) =>
    r.type === "RANKED" ? Number(r.props.rank ?? 0) : -1;
  for (const r of [...relationships].sort((a, b) => rank(a) - rank(b))) {
    if ((r.type === "USES" || r.type === "USED") && folded.has(r.from)) continue;
    const p = r.props;
    const uses = r.type === "BUILT" || r.type === "WORKED_AS" ? tools(r.to) : [];
    const target = nodes.find((n) => n.id === r.to);
    const sub =
      r.type === "HAS_SKILL"
        ? `level ${String(p.level)} · ${String(p.years)} y · ${p.basis === "stated" ? "stated" : "from dated work"}`
        : r.type === "RANKED"
          ? [p.rank !== undefined ? `#${String(p.rank)}` : null, p.label, p.score]
              .filter((x) => x !== null && x !== undefined)
              .map(String)
              .join(" · ")
          : [
              target ? span(target.props.from, target.props.to) : null,
              uses.length ? `uses ${uses.join(", ")}` : null,
            ]
              .filter(Boolean)
              .join(" · ");
    lines.push({
      key: `${r.from}-${r.type}-${r.to}`,
      head: (
        <>
          <strong>{r.fromName}</strong>{" "}
          <code className={`replay-facts__type replay-facts__type--${r.type.toLowerCase()}`}>
            {r.type}
          </code>{" "}
          <strong>{r.toName}</strong>
          {r.type === "HAS_SKILL" && fresh.has(r.toName) ? (
            <>
              {" "}
              <span className="pf-new">new</span>
            </>
          ) : null}
        </>
      ),
      sub,
    });
  }
  const SHOWN = 10;
  return (
    <>
      <ul className="replay-facts__list">
        {lines.slice(0, SHOWN).map((l) => (
          <li key={l.key}>
            <span>{l.head}</span>
            {l.sub ? <span className="replay-facts__sub">{l.sub}</span> : null}
          </li>
        ))}
      </ul>
      {lines.length > SHOWN ? (
        <p className="replay-facts__note">And {lines.length - SHOWN} more like these.</p>
      ) : null}
      <p className="replay-facts__note">
        Each carries <code className="pf-id">src: {src.slice(0, 14)}…</code>, the execution of this
        step's tool call.
      </p>
      <Link to={props.explorer}>See these facts in the explorer</Link>
    </>
  );
}

function NoFacts({ step, confirm }: { step: ReplayStep; confirm: boolean }) {
  const text =
    step.kind === "user"
      ? "None. A message writes nothing; facts come from tools, and a profile change only once the user confirms it."
      : step.kind === "tool"
        ? confirm
          ? "None yet. The tool proposed a change; nothing is written until its card is confirmed."
          : "None yet. What this call wrote shows with its card, the next step."
        : "None. Replies and notes write nothing to the graph.";
  return <p className="replay-facts__none">{text}</p>;
}

/** The step after this one, drawn faintly. */
function NextStep({ step, items, n }: { step: ReplayStep; items: ChatItem[]; n: number }) {
  const line = stepLine(step, items);
  return (
    <div className="replay-next">
      <span className="pf-eyebrow">Step {n}, not played yet</span>
      {step.kind === "user" ? (
        <ChatTurn speaker="user" text={line} />
      ) : step.kind === "reply" ? (
        <ChatTurn speaker="assistant" text={line} />
      ) : step.kind === "tool" ? (
        <ChatTurn speaker="assistant" tools={[{ name: line, status: "running" }]} />
      ) : (
        <p className="replay-next__text">{line}</p>
      )}
    </div>
  );
}

/** Whether a step's call asked the user to confirm. */
function confirmStep(step: ReplayStep, items: ChatItem[]): boolean {
  const item = items[step.item];
  if (step.call === undefined || item?.kind !== "assistant") return false;
  return Boolean(item.calls[step.call]?.confirmation);
}

function SessionReplay(props: {
  list: ReplayList;
  session: string;
  step: number | null;
  exec: string | null;
}) {
  const view = useApi<SessionView>(`/api/replay/${encodeURIComponent(props.session)}`);
  const items = useMemo(() => (view.state === "ready" ? fromView(view.data) : []), [view]);
  const steps = useMemo(() => stepsOf(items), [items]);
  const fromExec =
    props.exec && props.step === null
      ? stepOfExecution(items, steps, props.exec.replace(/^exec:/, ""))
      : undefined;
  const at = Math.min(Math.max((props.step ?? (fromExec ?? 0) + 1) - 1, 0), steps.length - 1);
  const go = (n: number) => navigate(replayHref(props.session, n + 1), { replace: true });
  const selectId = useId();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select")) return;
      if (e.key === "ArrowRight" && at < steps.length - 1) go(at + 1);
      if (e.key === "ArrowLeft" && at > 0) go(at - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (view.state === "loading") return <Notice kind="loading" title="Reading the recording" />;
  if (view.state === "error") return <Notice kind="error" code={view.error.code} />;
  const session = view.data.session;
  const lane = laneOf(session.lane);
  const step = steps[at];
  const shown = step ? itemsAt(items, steps, at) : [];
  const call = step ? executionOf(step, items) : undefined;
  const explorer =
    lane === "hiring"
      ? explorerHref(`Brief:${session.id}`, "replay")
      : explorerHref(`Builder:${session.subject ?? ""}`, "replay");
  const next = steps[at + 1];
  const sessions = [...props.list.sessions].sort((a, b) =>
    a.created_at.localeCompare(b.created_at),
  );

  return (
    <>
      <section aria-label="Replay controls" className="chat-bar replay-bar">
        <div className="replay-bar__title">
          <span className="pf-eyebrow">
            Recorded session · {LANE_INFO[lane].name.toLowerCase()} lane · {props.list.recording}
          </span>
          <h1 className="replay-bar__h1">
            {session.title ??
              `${subjectName(lane, session.subject, null)} in the ${LANE_INFO[lane].name.toLowerCase()} lane`}
          </h1>
        </div>
        {sessions.length > 1 ? (
          <label className="chat-bar__who" htmlFor={selectId}>
            <span className="pf-field__label">Session</span>
            <select
              id={selectId}
              className="pf-input"
              value={session.id}
              onChange={(e) => navigate(replayHref(e.target.value))}
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title ?? s.id} ({LANE_INFO[laneOf(s.lane)].name.toLowerCase()})
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div className="replay-bar__steps">
          <Button variant="quiet" disabled={at <= 0} onClick={() => go(at - 1)}>
            Previous step
          </Button>
          <span className="replay-bar__count" aria-live="polite">
            Step {steps.length ? at + 1 : 0} of {steps.length}
          </span>
          <Button variant="primary" disabled={at >= steps.length - 1} onClick={() => go(at + 1)}>
            Next step
          </Button>
        </div>
      </section>
      <p className="explorer-strip">
        A replay reads the recorded store. Nothing here calls a model or writes to the graph. The
        arrow keys step too.
      </p>
      <main className="replay">
        {steps.length === 0 ? (
          <Notice kind="empty" title="This session has no turns yet" />
        ) : (
          <>
            <nav aria-label="Steps" className="replay-steps">
              <ol className="replay-steps__list">
                {steps.map((s, n) => (
                  <li key={`${s.kind}-${s.item}-${s.call ?? ""}`}>
                    <Link
                      to={replayHref(session.id, n + 1)}
                      aria-current={n === at ? "step" : undefined}
                      className={`replay-steps__item${n > at ? " replay-steps__item--later" : ""}`}
                      onClick={(e) => {
                        e.preventDefault();
                        go(n);
                      }}
                    >
                      <span className="pf-eyebrow">
                        Step {n + 1} · {STEP_NAME[s.kind]}
                      </span>
                      {s.kind === "tool" ? (
                        <code className="replay-steps__tool">{stepLine(s, items)}</code>
                      ) : (
                        <span className="replay-steps__text">{stepLine(s, items)}</span>
                      )}
                    </Link>
                  </li>
                ))}
              </ol>
            </nav>
            <section
              aria-label={`The conversation at step ${at + 1}`}
              className="chat-thread replay-thread"
            >
              <Thread items={shown} busy onAnswer={() => {}} />
              {next ? <NextStep step={next} items={items} n={at + 2} /> : null}
            </section>
            <aside aria-label="Facts this step wrote" className="replay-facts">
              <span className="pf-eyebrow">Facts this step wrote</span>
              {call?.executionId ? (
                <StepFacts key={call.executionId} call={call} explorer={explorer} />
              ) : step ? (
                <NoFacts step={step} confirm={confirmStep(step, items)} />
              ) : null}
            </aside>
          </>
        )}
      </main>
    </>
  );
}

export function Replay() {
  const { query } = useLocation();
  const exec = query.get("exec");
  const sessionParam = query.get("session");
  const stepParam = Number(query.get("step"));
  const list = useApi<ReplayList>(exec && !sessionParam ? null : "/api/replay");
  if (exec && !sessionParam) {
    return (
      <main className="page">
        <ExecLookup exec={exec} />
      </main>
    );
  }
  if (list.state === "loading") {
    return (
      <main className="page">
        <Notice kind="loading" title="Opening the recording" />
      </main>
    );
  }
  if (list.state === "error") {
    return (
      <main className="page">
        <Notice
          kind="error"
          code={list.error.code}
          action={
            <span className="replay-actions">
              <Link to="/search" className="pf-btn pf-btn--quiet">
                Search the graph
              </Link>
              <Link to={explorerHref("Builder:h-ines")} className="pf-btn pf-btn--quiet">
                Open the explorer
              </Link>
            </span>
          }
        />
      </main>
    );
  }
  const first = [...list.data.sessions].sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
  const session = sessionParam ?? first?.id;
  if (!session) {
    return (
      <main className="page">
        <Notice kind="empty" title="The recording has no sessions" />
      </main>
    );
  }
  return (
    <SessionReplay
      key={session}
      list={list.data}
      session={session}
      step={Number.isInteger(stepParam) && stepParam > 0 ? stepParam : null}
      exec={exec}
    />
  );
}
