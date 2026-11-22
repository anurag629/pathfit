// P08.T04 and T05: a chat, step 3 (D-045). A message, an answer to a card, or picking a stopped
// turn back up each stream Loom's events over SSE; when the stream ends the chat reloads what the
// graph stored, so the screen always matches it. The builder lane redraws the builder's routes
// after every saved card; the hiring lane shows the brief the session holds.
import type {
  BriefProblem,
  Card,
  LaneId,
  PublicBrief,
  SessionStatus,
  SessionView,
} from "@pathfit/contracts";
import { type KeyboardEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { ApiFailure, api, useApi } from "../api.ts";
import { BriefPanel, FitPanel } from "../chat/cards.tsx";
import { draftKeyOf, takeFirst } from "../chat/handoff.ts";
import {
  DEFAULT_SUBJECT,
  LANE_INFO,
  LANE_ORDER,
  laneOf,
  type Personas,
  subjectName,
  suggestion,
  whoOptions,
} from "../chat/lanes.ts";
import {
  answered,
  applyEvent,
  type ChatCall,
  type ChatItem,
  fromView,
  latestCard,
  savedCount,
  waitingCard,
} from "../chat/model.ts";
import { streamRun } from "../chat/stream.ts";
import { Thread } from "../chat/thread.tsx";
import { Notice } from "../ds/notice.tsx";
import { Button } from "../ds/parts.tsx";
import { Link, navigate, useLocation } from "../router.tsx";
import { useSettings } from "../shell.tsx";
import { chatHref } from "./chat-start.tsx";

const SAVES: Record<LaneId, string> = {
  builder: "Nothing is saved until you confirm a card.",
  hiring: "The brief and each search are stored as you go. Posting a job waits for your confirm.",
  find_work: "Applying waits for your confirm.",
};

/**
 * A new chat lives at /chat/new until its first message creates the session, then the URL becomes
 * /chat/:id. CREATED maps that id to the view it was created in, so the URL change keeps the view
 * (and its stream); GENERATION gives the next /chat/new for the same lane and persona a new one.
 */
const CREATED = new Map<string, string>();
const GENERATION = new Map<string, number>();

function asFailure(e: unknown): ApiFailure {
  return e instanceof ApiFailure ? e : new ApiFailure("internal", String(e), 0);
}

function LaneBar(props: {
  lane: LaneId;
  subject: string | null;
  personas: Personas | null;
  running: boolean;
}) {
  const selectId = useId();
  const options = whoOptions(props.lane, props.personas);
  const current = props.subject ?? "";
  const known = options.some((o) => o.id === current);
  return (
    <section aria-label="Lane" className="chat-bar">
      <nav aria-label="Chat lane" className="segmented segmented--dark">
        {LANE_ORDER.map((id) => (
          <Link
            key={id}
            to={chatHref(id, DEFAULT_SUBJECT[id])}
            aria-current={id === props.lane ? "page" : undefined}
            className="segmented__item"
          >
            {LANE_INFO[id].name}
          </Link>
        ))}
      </nav>
      <label className="chat-bar__who" htmlFor={selectId}>
        <span className="pf-field__label">Acting as</span>
        <select
          id={selectId}
          className="pf-input"
          value={current}
          disabled={props.running}
          onChange={(e) => navigate(chatHref(props.lane, e.target.value))}
        >
          {known ? null : (
            <option value={current}>
              {subjectName(props.lane, props.subject, props.personas)}
            </option>
          )}
          {options.map((o) => (
            <option key={o.id || "new"} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <span className="chat-bar__note">{SAVES[props.lane]}</span>
    </section>
  );
}

interface ChatViewProps {
  /** The stored session, or null for a chat that starts with its first message. */
  initial: string | null;
  lane: LaneId;
  subject: string;
  /** The lane and persona of a new chat, and this view's own key. */
  draftKey: string;
  instance: string;
  /** A posted job the new hiring chat starts from (P12): the server seeds the brief from it. */
  job: string | null;
}

function ChatView(props: ChatViewProps) {
  const { settings } = useSettings();
  const personas = useApi<Personas>("/api/personas");
  const people = personas.state === "ready" ? personas.data : null;
  const [session, setSession] = useState<string | null>(props.initial);
  const [lane, setLane] = useState<LaneId>(props.lane);
  const [subject, setSubject] = useState<string | null>(
    props.initial ? null : props.subject || null,
  );
  const [items, setItems] = useState<ChatItem[]>([]);
  const [status, setStatus] = useState<SessionStatus>("idle");
  const [loaded, setLoaded] = useState<"loading" | "ready" | ApiFailure>(
    props.initial ? "loading" : "ready",
  );
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [draft, setDraft] = useState("");
  const abort = useRef<AbortController | null>(null);
  /** The session this view created; its URL change needs no reload. */
  const own = useRef<string | null>(null);
  const stick = useRef(true);
  const end = useRef<HTMLDivElement | null>(null);
  const composer = useRef<HTMLTextAreaElement | null>(null);
  const inputId = useId();

  const refresh = useCallback(async (id: string): Promise<SessionStatus> => {
    const view = await api<SessionView>(`/api/sessions/${encodeURIComponent(id)}`, {
      cache: "no-store",
    });
    setItems(fromView(view));
    setStatus(view.status);
    setLane(laneOf(view.session.lane));
    setSubject(view.session.subject);
    setLoaded("ready");
    return view.status;
  }, []);

  useEffect(() => {
    if (!props.initial || props.initial === own.current) return;
    refresh(props.initial).catch((e: unknown) => setLoaded(asFailure(e)));
  }, [props.initial, refresh]);

  // A chat opened with its first message already written (a picked job, a pasted description)
  // sends it once the key is known to be held; without a key it waits in the composer.
  const firstTaken = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once, when the settings arrive
  useEffect(() => {
    if (props.initial || firstTaken.current || settings === null) return;
    firstTaken.current = true;
    const first = takeFirst(props.draftKey);
    if (!first) return;
    if (settings.hasKey) void send(first);
    else setDraft(first);
  }, [settings]);

  // Follow the conversation while the reader is at the bottom; leave them be if they scrolled up.
  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      stick.current = window.innerHeight + window.scrollY >= doc.scrollHeight - 160;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: items is the trigger; the effect reads the DOM.
  useEffect(() => {
    if (stick.current && items.length > 0) end.current?.scrollIntoView({ block: "end" });
  }, [items, running]);
  // Stop a running stream when the chat is left.
  useEffect(() => () => abort.current?.abort(), []);

  const go = async (id: string, path: string, body: unknown) => {
    const controller = new AbortController();
    abort.current = controller;
    setRunning(true);
    setFailure(null);
    stick.current = true;
    try {
      const done = await streamRun(
        path,
        body,
        (event) => {
          if (event.type === "done") setStatus(event.status);
          else setItems((prev) => applyEvent(prev, event));
        },
        controller.signal,
      );
      if (done) setStatus(done.status);
    } catch (e) {
      if (!controller.signal.aborted) setFailure(asFailure(e));
    } finally {
      abort.current = null;
      try {
        let now = await refresh(id);
        // Stopping drops the stream at once, but the server takes a moment to wind the run down.
        // Wait for that (up to about 3 s) rather than call the chat busy.
        for (let i = 0; controller.signal.aborted && now === "running" && i < 20; i++) {
          await new Promise((r) => setTimeout(r, 150));
          now = await refresh(id);
        }
      } catch (e) {
        setFailure(asFailure(e));
      }
      setRunning(false);
    }
  };

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || running) return;
    if (settings && !settings.hasKey) {
      setFailure(new ApiFailure("no_key", "No model key.", 409));
      return;
    }
    let id = session;
    setDraft("");
    if (!id) {
      try {
        const created = await api<{ id: string; lane: string; subject: string }>("/api/sessions", {
          method: "POST",
          body: JSON.stringify({
            lane,
            ...(subject ? { subject } : {}),
            ...(props.job && lane === "hiring" && subject ? { job: props.job } : {}),
          }),
        });
        id = created.id;
        own.current = id;
        CREATED.set(id, props.instance);
        GENERATION.set(props.draftKey, (GENERATION.get(props.draftKey) ?? 0) + 1);
        setSession(id);
        setSubject(created.subject);
        navigate(`/chat/${id}`, { replace: true });
      } catch (e) {
        setDraft(text);
        setFailure(asFailure(e));
        return;
      }
    }
    setItems((prev) => [...prev, { kind: "user", text: message }]);
    await go(id, `/api/sessions/${encodeURIComponent(id)}/messages`, { text: message });
  };

  const answer = async (call: ChatCall, decision: "confirm" | "reject") => {
    const conf = call.confirmation;
    if (!session || !conf || running) return;
    setItems((prev) => answered(prev, conf.id, decision === "confirm" ? "confirmed" : "rejected"));
    await go(
      session,
      `/api/sessions/${encodeURIComponent(session)}/confirmations/${encodeURIComponent(conf.id)}`,
      { decision, ...(decision === "confirm" ? { payloadHash: conf.payloadHash } : {}) },
    );
  };

  const resume = () => {
    if (session) void go(session, `/api/sessions/${encodeURIComponent(session)}/run`, {});
  };

  const briefCard = latestCard(items, "brief");
  // A chat started from a posted job holds that job's brief before any update_brief card (P12).
  const held = useApi<{ brief: PublicBrief | null; problems: BriefProblem[] }>(
    lane === "hiring" && session && !briefCard
      ? `/api/sessions/${encodeURIComponent(session)}/brief`
      : null,
  );
  const shownBrief =
    briefCard ??
    (held.state === "ready" && held.data.brief
      ? ({ kind: "brief", brief: held.data.brief, problems: held.data.problems } as Card)
      : undefined);

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(draft);
    }
  };

  if (loaded === "loading") {
    return (
      <main className="page">
        <Notice kind="loading" title="Opening the chat" />
      </main>
    );
  }
  if (loaded instanceof ApiFailure) {
    return (
      <main className="page">
        <Notice
          kind="error"
          code={loaded.code === "not_found" ? "unknown_session" : loaded.code}
          action={<Link to="/chat">Start a new chat</Link>}
        />
      </main>
    );
  }

  const waiting = waitingCard(items);
  const noKey = settings !== null && !settings.hasKey;
  const settingsHref = `/settings?next=${encodeURIComponent(
    session ? `/chat/${session}` : chatHref(lane, subject ?? ""),
  )}`;
  const company = people?.companies.find((c) => c.id === subject)?.name ?? null;
  const say = suggestion(lane, subject ?? "", people);
  const aside =
    lane === "builder" ? (
      <FitPanel builder={subject} version={savedCount(items)} personas={people} />
    ) : lane === "hiring" ? (
      <BriefPanel card={shownBrief} session={session} company={company} />
    ) : null;

  return (
    <>
      <LaneBar lane={lane} subject={subject} personas={people} running={running} />
      <main className={aside ? "chat" : "chat chat--single"}>
        <section aria-label="Conversation" className="chat-thread">
          {items.length === 0 ? (
            <div className="chat-empty">
              <span className="pf-eyebrow">
                {LANE_INFO[lane].name} lane · {subjectName(lane, subject, people)}
              </span>
              <p className="chat-empty__text">{LANE_INFO[lane].text}</p>
              <button
                type="button"
                className="chat-empty__try"
                onClick={() => {
                  setDraft(say);
                  composer.current?.focus();
                }}
              >
                <span className="pf-field__label">Try saying</span>
                <span>"{say}"</span>
              </button>
            </div>
          ) : null}
          <Thread items={items} busy={running} onAnswer={answer} />
          {running ? (
            <p className="chat-working" role="status">
              <span className="chat-working__dot" aria-hidden="true" />
              Pathfit is working
            </p>
          ) : null}
          {!running && (status === "open" || status === "cancelling") ? (
            <Notice
              kind="empty"
              title="This turn stopped before it finished"
              action={
                <Button variant="quiet" onClick={resume}>
                  Pick it up
                </Button>
              }
            >
              <p className="pf-notice__hint">Pathfit continues from what the graph stored.</p>
            </Notice>
          ) : null}
          {!running && status === "running" ? (
            <Notice
              kind="error"
              code="busy"
              action={
                <Button variant="quiet" onClick={() => session && refresh(session).catch(() => {})}>
                  Reload
                </Button>
              }
            />
          ) : null}
          {failure ? (
            <Notice
              kind="error"
              code={failure.code}
              detail={failure.code === "provider" ? failure.message : undefined}
              action={
                failure.code === "no_key" || failure.code === "provider" ? (
                  <Link to={settingsHref} className="pf-btn pf-btn--primary">
                    Open Settings
                  </Link>
                ) : (
                  <Button variant="ghost" onClick={() => setFailure(null)}>
                    Dismiss
                  </Button>
                )
              }
            />
          ) : null}
          {noKey && !failure ? (
            <Notice
              kind="error"
              code="no_key"
              action={
                <Link to={settingsHref} className="pf-btn pf-btn--primary">
                  Add a key
                </Link>
              }
            />
          ) : null}
          <form
            className="chat-composer"
            onSubmit={(e) => {
              e.preventDefault();
              void send(draft);
            }}
          >
            <label className="pf-field" htmlFor={inputId}>
              <span className="pf-field__label">Message</span>
              <textarea
                id={inputId}
                ref={composer}
                className="chat-composer__input"
                rows={2}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onKey}
                maxLength={20_000}
                placeholder={
                  lane === "builder"
                    ? "Tell Pathfit about a project, a role or a skill"
                    : lane === "hiring"
                      ? "Describe the role, or ask about a builder"
                      : "Ask which jobs fit, or apply to one"
                }
              />
            </label>
            <div className="chat-composer__row">
              <span className="chat-composer__hint">
                {waiting
                  ? "A card is waiting. Sending a message sets it aside unsaved."
                  : "Enter sends · Shift+Enter for a new line"}
              </span>
              {running ? (
                <Button variant="quiet" onClick={() => abort.current?.abort()}>
                  Stop
                </Button>
              ) : (
                <Button variant="primary" type="submit" disabled={!draft.trim() || noKey}>
                  Send
                </Button>
              )}
            </div>
          </form>
          <div ref={end} />
        </section>
        {aside}
      </main>
    </>
  );
}

/** `/chat/new?lane=&as=` starts a chat; `/chat/:id` opens a stored one. */
export function Chat() {
  const { path, query } = useLocation();
  const id = decodeURIComponent(path.slice("/chat/".length));
  const lane = laneOf(query.get("lane"));
  const subject = query.get("as") ?? DEFAULT_SUBJECT[lane];
  const job = query.get("job");
  const draftKey = draftKeyOf(lane, subject, job);
  const instance =
    id === "new" ? `${draftKey}#${GENERATION.get(draftKey) ?? 0}` : (CREATED.get(id) ?? id);
  return (
    <ChatView
      key={instance}
      instance={instance}
      initial={id === "new" ? null : id}
      lane={lane}
      subject={subject}
      draftKey={draftKey}
      job={job}
    />
  );
}
