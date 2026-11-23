// What a tool shows in the chat: the confirmation card with its station diff, the results and
// jobs cards, an explanation drawn as routes with the chat turn behind its facts, and a posted job.
import type {
  BriefInput,
  BriefProblem,
  Card,
  ExplainView,
  Label,
  MatchResult,
  PublicBrief,
} from "@pathfit/contracts";
import { useEffect, useRef, useState } from "react";
import { ApiFailure, api, useApi } from "../api.ts";
import { briefHref } from "../brief.ts";
import { HERO_JOB } from "../demo.ts";
import {
  type CardClaim,
  ConfirmationCard,
  type ConfirmationCardProps,
  type DiffStation,
} from "../ds/chat.tsx";
import { Notice } from "../ds/notice.tsx";
import { LabelPill, RequirementChip, RouteStrip } from "../ds/parts.tsx";
import { RouteMap } from "../ds/route.tsx";
import { briefFacts } from "../format.ts";
import { openNode, openSource } from "../pages/results.tsx";
import { Link } from "../router.tsx";
import { routesOf, stripOf } from "../routes.ts";
import type { Personas } from "./lanes.ts";
import type { ChatCall } from "./model.ts";

const LABEL_TEXT: Record<Label, string> = {
  "strong match": "Strong match",
  match: "Match",
  "near miss": "Near miss",
  partial: "Partial",
};

// Confirmation -----------------------------------------------------------------------------------

interface Preview {
  title?: string;
  builder?: { id: string; name: string };
  changes?: string[];
  claims?: CardClaim[];
}

type CardState = NonNullable<ConfirmationCardProps["state"]>;

function cardState(state: string, expiresAt: string): CardState {
  if (state === "pending") return Date.parse(expiresAt) > Date.now() ? "pending" : "expired";
  if (state === "confirmed") return "confirmed";
  if (state === "expired") return "expired";
  return "rejected";
}

/** "Expires in 9 min", counted down while the card waits. */
function useExpiry(expiresAt: string, live: boolean): string | undefined {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, [live]);
  if (!live) return undefined;
  const min = Math.max(0, Math.round((Date.parse(expiresAt) - now) / 60_000));
  return min <= 1 ? "Expires in a minute" : `Expires in ${min} min`;
}

/** The skills a change touches as stations on the builder's line: new ones ringed. */
export function stationsOf(claims: CardClaim[]): DiffStation[] {
  // Kept stations first, so the line reads as extended by the new ones.
  const ordered = [...claims.filter((c) => c.before), ...claims.filter((c) => !c.before)];
  return ordered.map((c) => ({
    name: c.name,
    change: c.before ? "kept" : "new",
    caption: c.before ? `level ${c.level} · ${c.years} y` : `new · level ${c.level}`,
  }));
}

/** The `src` a confirmed change wrote its facts with, from the card its tool sent after. */
function savedSrc(call: ChatCall): string | undefined {
  for (const card of call.cards) {
    if (card.kind === "profile" && typeof card.src === "string") return card.src;
    if (card.kind === "application" && typeof card.application === "string") {
      return `exec:${card.application}`;
    }
  }
  return undefined;
}

export function ConfirmView(props: {
  call: ChatCall;
  busy: boolean;
  onAnswer: (call: ChatCall, decision: "confirm" | "reject") => void;
}) {
  const conf = props.call.confirmation;
  const state = conf ? cardState(conf.state, conf.expiresAt) : "rejected";
  const expires = useExpiry(conf?.expiresAt ?? "", state === "pending");
  if (!conf) return null;
  const preview = (conf.preview ?? {}) as Preview;
  const claims = preview.claims ?? [];
  const src = savedSrc(props.call);
  return (
    <ConfirmationCard
      title={preview.title ?? "Confirm this change?"}
      changes={preview.changes ?? []}
      claims={claims}
      {...(preview.builder && claims.length > 0
        ? { origin: preview.builder.name, stations: stationsOf(claims) }
        : {})}
      state={state}
      {...(expires ? { expires } : {})}
      {...(src ? { src } : {})}
      busy={props.busy}
      onConfirm={() => props.onAnswer(props.call, "confirm")}
      onReject={() => props.onAnswer(props.call, "reject")}
    />
  );
}

// Results and jobs -------------------------------------------------------------------------------

interface CompactRow {
  rank: number;
  score: number;
  label: Label;
}

interface ResultRow extends CompactRow {
  builder: { id: string; name: string; headline: string; city: string; country: string };
}

interface JobRow extends CompactRow {
  job: { id: string; title: string; company: string; city: string; country: string };
}

function Ranked<T extends CompactRow>(props: {
  rows: T[];
  name: (row: T) => string;
  place: (row: T) => string;
  href: (row: T) => string | null;
}) {
  return (
    <ol className="chat-card__rows">
      {props.rows.map((r) => {
        const href = props.href(r);
        return (
          <li key={r.rank} className="chat-card__row">
            <span className="chat-card__rank">{r.rank}</span>
            <span className="chat-card__who">
              {href ? (
                <Link to={href} className="chat-card__name">
                  {props.name(r)}
                </Link>
              ) : (
                <span className="chat-card__name">{props.name(r)}</span>
              )}
              <span className="chat-card__place">{props.place(r)}</span>
            </span>
            <LabelPill label={r.label} />
            <span className="chat-card__score">{r.score}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** The chat a card sits in, so the results page it opens can link back to it. */
function fromChat(href: string, session: string | null | undefined): string {
  return session ? `${href}&session=${encodeURIComponent(session)}` : href;
}

export function ResultsCard({
  card,
  session,
}: {
  card: Card;
  session?: string | null | undefined;
}) {
  const rows = (card.results ?? []) as ResultRow[];
  const searched = card.brief as { title: string | null; input?: BriefInput } | undefined;
  const all = searched?.input ? briefHref(searched.input, session) : null;
  const total = Number(card.total ?? rows.length);
  return (
    <section className="chat-card" aria-label="Results card">
      <header className="chat-card__head">
        <span className="chat-card__title">Results · {searched?.title ?? "the brief"}</span>
        <span className="chat-card__meta">{total} ranked · the run is stored in the graph</span>
      </header>
      <Ranked
        rows={rows}
        name={(r) => r.builder.name}
        place={(r) => `${r.builder.city}, ${r.builder.country}`}
        href={(r) => (all ? `${all}&b=${encodeURIComponent(r.builder.id)}` : null)}
      />
      {all ? (
        <footer className="chat-card__foot">
          <Link to={all}>Open all {total} with their routes</Link>
        </footer>
      ) : null}
    </section>
  );
}

export function JobsCard({ card, session }: { card: Card; session?: string | null | undefined }) {
  const rows = (card.results ?? []) as JobRow[];
  const openers = (card.openers ?? []) as { text: string }[];
  const builder = String(card.builder ?? "");
  // What find_jobs was asked to keep, such as "Go, Europe, remote" (D-059: no filter form).
  const filters = typeof card.filters === "string" ? card.filters : null;
  return (
    <section className="chat-card" aria-label="Jobs card">
      <header className="chat-card__head">
        <span className="chat-card__title">Jobs that fit{filters ? ` · ${filters}` : ""}</span>
        <span className="chat-card__meta">{Number(card.total ?? rows.length)} jobs ranked</span>
      </header>
      <Ranked
        rows={rows}
        name={(r) => `${r.job.title} · ${r.job.company}`}
        place={(r) => `${r.job.city}, ${r.job.country}`}
        href={(r) =>
          fromChat(
            `/results?job=${encodeURIComponent(r.job.id)}&b=${encodeURIComponent(builder)}`,
            session,
          )
        }
      />
      {openers.length > 0 ? (
        <footer className="chat-card__foot">
          <span className="pf-eyebrow">One skill away</span>
          <ul className="chat-card__openers">
            {openers.map((o) => (
              <li key={o.text}>{o.text}</li>
            ))}
          </ul>
        </footer>
      ) : null}
    </section>
  );
}

export function JobPostedCard({
  card,
  session,
}: {
  card: Card;
  session?: string | null | undefined;
}) {
  const job = String(card.job ?? "");
  return (
    <section className="chat-card chat-card--note" aria-label="Job posted">
      <span>
        Posted <strong>{String(card.title ?? job)}</strong> at {String(card.company ?? "")}.
      </span>
      <Link to={fromChat(`/results?job=${encodeURIComponent(job)}`, session)}>See who fits it</Link>
    </section>
  );
}

// Explanation ------------------------------------------------------------------------------------

interface Origin {
  session: string;
  user_text: string;
}

/** Where a builder's must-have facts came from: their own chat, quoted. */
function ChatOrigin({ match }: { match: MatchResult }) {
  const must = match.requirements.filter((r) => r.must);
  const fromChat = must.filter((r) => r.evidence.some((e) => e.src.startsWith("exec:")));
  const src = fromChat[0]?.evidence.find((e) => e.src.startsWith("exec:"))?.src ?? null;
  const origin = useApi<{ origin: Origin | null }>(
    src ? `/api/provenance?src=${encodeURIComponent(src)}` : null,
  );
  if (!src) return null;
  const name = match.builder.name.split(" ")[0];
  const count =
    fromChat.length === must.length
      ? must.length === 2
        ? "Both must-haves come"
        : "Every must-have comes"
      : `${fromChat.length} of ${must.length} must-haves come`;
  const said = origin.state === "ready" ? origin.data.origin : null;
  return (
    <div className="chat-origin">
      <span className="pf-eyebrow chat-origin__eyebrow">
        {count} from {name}'s own chat
      </span>
      {said ? <blockquote className="results-quote">"{said.user_text}"</blockquote> : null}
      <span className="chat-origin__meta">
        {name}, builder lane, confirmed on the card.{" "}
        {said ? <Link to={`/chat/${said.session}`}>Open that chat</Link> : null}
      </span>
    </div>
  );
}

export function ExplanationCard({ card, job }: { card: Card; job: string }) {
  const match = card.result as MatchResult | undefined;
  if (!match) return null;
  return (
    <section className="chat-explain" aria-label="Explanation card">
      <RouteMap
        builder={match.builder.name}
        job={job}
        requirements={routesOf(match)}
        onStation={openNode}
        onSource={openSource}
      />
      <ChatOrigin match={match} />
    </section>
  );
}

// Side panels ------------------------------------------------------------------------------------

interface Fit {
  job: string;
  version: number;
  view: ExplainView;
  before: ExplainView | null;
}

/** Requirements whose route changed since the last saved card: they draw in again. */
function freshNames(view: ExplainView, before: ExplainView | null): Set<string> {
  const fresh = new Set<string>();
  if (!before) return fresh;
  for (const r of view.result.requirements) {
    const was = before.result.requirements.find((b) => b.key === r.key);
    if (!was) continue;
    const newEvidence = r.evidence.some((e) => !was.evidence.some((w) => w.id === e.id));
    if (was.tier !== r.tier || newEvidence) fresh.add(r.name);
  }
  return fresh;
}

/** The builder's routes to one job, fetched again after every saved card (beat 2). */
export function FitPanel(props: {
  builder: string | null;
  version: number;
  personas: Personas | null;
}) {
  const [job, setJob] = useState(HERO_JOB);
  const [fit, setFit] = useState<Fit | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);
  const last = useRef<Fit | null>(null);
  last.current = fit;
  const { builder, version } = props;

  useEffect(() => {
    if (!builder) return;
    const abort = new AbortController();
    setError(null);
    api<ExplainView>(
      `/api/explain?job=${encodeURIComponent(job)}&builder=${encodeURIComponent(builder)}`,
      { signal: abort.signal, cache: "no-store" },
    ).then(
      (view) => {
        const prev = last.current;
        const before =
          prev && prev.job === job ? (prev.version < version ? prev.view : prev.before) : null;
        setFit({ job, version, view, before });
      },
      (e: unknown) => {
        if (abort.signal.aborted) return;
        setError(e instanceof ApiFailure ? e : new ApiFailure("internal", String(e), 0));
      },
    );
    return () => abort.abort();
  }, [builder, job, version]);

  const jobs = (props.personas?.companies ?? []).flatMap((c) =>
    c.jobs.map((j) => ({ id: j.id, label: `${j.title} · ${c.name}` })),
  );
  const picker =
    jobs.length > 0 ? (
      <label className="chat-fit__pick">
        <span className="pf-field__label">Fit to</span>
        <select
          className="pf-input"
          value={job}
          onChange={(e) => {
            setFit(null);
            setJob(e.target.value);
          }}
        >
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.label}
            </option>
          ))}
        </select>
      </label>
    ) : null;

  const shown = fit && fit.job === job ? fit : null;
  if (!builder || error?.code === "not_found") {
    return (
      <aside className="chat-aside" aria-label="Your routes">
        {picker}
        <Notice kind="empty" title="No profile yet">
          <p className="pf-notice__hint">
            Your routes to this job appear here once your first card is saved.
          </p>
        </Notice>
      </aside>
    );
  }
  if (error) {
    return (
      <aside className="chat-aside" aria-label="Your routes">
        <Notice kind="error" code={error.code} />
      </aside>
    );
  }
  if (!shown) {
    return (
      <aside className="chat-aside" aria-label="Your routes">
        {picker}
        <Notice kind="loading" title="Drawing your routes" />
      </aside>
    );
  }
  const { view, before } = shown;
  const match = view.result;
  const title = view.brief.title ?? "this job";
  const fresh = freshNames(view, before);
  const moved =
    before && (before.result.label !== match.label || before.result.score !== match.score);
  const sentence = before?.result.nearMisses.find((n) => n.must)?.text;
  return (
    <aside className="chat-aside" aria-label={`${match.builder.name}'s routes to ${title}`}>
      {picker}
      <div className="chat-fit__head">
        <div className="chat-fit__what">
          <span className="pf-eyebrow">Your fit, redrawn as facts land</span>
          <span className="chat-fit__title">
            {title}
            {view.brief.company ? ` · ${view.brief.company}` : ""}
          </span>
        </div>
        <div className="chat-fit__label">
          {moved && before ? (
            <span className="chat-fit__was">
              {LABEL_TEXT[before.result.label]}, {before.result.score}
            </span>
          ) : null}
          <LabelPill label={match.label} />
          <span className="chat-card__score">{match.score}</span>
        </div>
      </div>
      <RouteMap
        builder={match.builder.name}
        job={title}
        requirements={routesOf(match).map((r) => ({ ...r, fresh: fresh.has(r.requirement.name) }))}
        onStation={openNode}
        onSource={openSource}
      />
      {moved && before ? (
        <div className="chat-fit__before">
          <span className="pf-eyebrow">Before this turn</span>
          <RouteStrip must={stripOf(before.result)} />
          {sentence ? <span className="chat-fit__sentence">{sentence}</span> : null}
        </div>
      ) : null}
    </aside>
  );
}

/** The brief a hiring session holds, as update_brief last saved it. */
export function BriefPanel(props: {
  card: Card | undefined;
  session: string | null;
  company: string | null;
}) {
  const brief = props.card?.brief as PublicBrief | undefined;
  const problems = (props.card?.problems ?? []) as BriefProblem[];
  return (
    <aside className="chat-aside" aria-label="The brief this session holds">
      <section className="results-aside__card">
        <span className="pf-eyebrow">The brief this session holds</span>
        {brief ? (
          <>
            <span className="chat-fit__title">{brief.title ?? "Untitled role"}</span>
            <div className="chip-row">
              {brief.requirements.map((r) => (
                <RequirementChip
                  key={r.key}
                  name={r.name}
                  must={r.must}
                  weight={r.weight}
                  minLevel={r.minLevel}
                />
              ))}
            </div>
            <p className="chat-brief__facts">{briefFacts(brief)}</p>
            {problems.length > 0 ? (
              <ul className="chat-brief__problems">
                {problems.map((p) => (
                  <li key={`${p.field}-${p.value}`}>{p.message}</li>
                ))}
              </ul>
            ) : null}
            <p className="results-aside__note">
              Stored as a Brief node for this session. Every search run hangs off it with its ranks,
              so the explorer can show what the agent saw.
            </p>
            {props.session ? (
              <Link to={`/explorer?node=${encodeURIComponent(`Brief:${props.session}`)}`}>
                Open the brief in the explorer
              </Link>
            ) : null}
          </>
        ) : (
          <p className="results-aside__note">
            {props.company
              ? `No brief yet. Ask for people for one of ${props.company}'s roles, or describe the role in your own words.`
              : "No brief yet. Describe the role you're hiring for: the skills it needs, where, and how it's worked."}
          </p>
        )}
      </section>
    </aside>
  );
}
