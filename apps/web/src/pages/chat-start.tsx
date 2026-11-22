// P08.T04: the chat picker, step 2 of starting a chat (D-045). Pick a lane and who to act as; the
// chat opens empty and the session is created with the first message.
import type { JobView, LaneId, SessionSummary } from "@pathfit/contracts";
import { useId, useState } from "react";
import { useApi } from "../api.ts";
import { leaveFirst, newChatHref } from "../chat/handoff.ts";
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
import { ChatSteps } from "../chat/steps.tsx";
import { cx } from "../ds/cx.ts";
import { Notice } from "../ds/notice.tsx";
import { RequirementChip } from "../ds/parts.tsx";
import { payLine, postedLine, postsLine, whereWord } from "../jobs.ts";
import { Link, navigate, useLocation } from "../router.tsx";
import { useSettings } from "../shell.tsx";

export function chatHref(lane: LaneId, subject: string): string {
  return `/chat/new?lane=${lane}${subject ? `&as=${encodeURIComponent(subject)}` : ""}`;
}

function EarlierChats({ personas }: { personas: Personas | null }) {
  const sessions = useApi<{ sessions: SessionSummary[] }>("/api/sessions");
  if (sessions.state !== "ready" || sessions.data.sessions.length === 0) return null;
  const list = sessions.data.sessions.filter((s) => s.title).slice(0, 6);
  if (list.length === 0) return null;
  return (
    <section aria-label="Earlier chats" className="chat-earlier">
      <span className="pf-eyebrow">Pick up an earlier chat</span>
      <ul className="chat-earlier__list">
        {list.map((s) => {
          const lane = laneOf(s.lane);
          return (
            <li key={s.id}>
              <Link to={`/chat/${s.id}`} className="chat-earlier__item">
                <span className="chat-earlier__title">{s.title}</span>
                <span className="chat-earlier__meta">
                  {LANE_INFO[lane].name} · {subjectName(lane, s.subject, personas)} ·{" "}
                  {new Date(s.created_at).toLocaleDateString(undefined, {
                    day: "numeric",
                    month: "short",
                  })}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

type Start = "job" | "paste" | "chat";

const STARTS: { id: Start; name: string; text: string }[] = [
  {
    id: "job",
    name: "One of your posts",
    text: "Search with a job you already posted. Its requirements become the brief.",
  },
  {
    id: "paste",
    name: "Paste a job description",
    text: "Paste the text of a JD. Pathfit reads it, shows you what it found, then searches.",
  },
  {
    id: "chat",
    name: "Describe it in chat",
    text: "Tell Pathfit about the role in your own words, a few questions at a time.",
  },
];

const MAX_PASTE = 8000;

/** The post a hiring chat would start from: its title, terms and requirements. */
function PostCard({ id, onStart }: { id: string; onStart: (title: string) => void }) {
  const job = useApi<JobView>(`/api/jobs/${encodeURIComponent(id)}`);
  if (job.state === "error") return <Notice kind="error" code={job.error.code} />;
  if (job.state === "loading") return <Notice kind="loading" title="Reading the post" />;
  const { post } = job.data;
  const overlap = job.data.brief.timezone?.minOverlapHours;
  const where =
    post.remote === "remote" && overlap && post.city
      ? `remote, ${overlap} h overlap with ${post.city.name}`
      : [whereWord(post.remote), post.city?.name].filter(Boolean).join(", ");
  const meta = [postedLine(post.posted_at), where, post.seniority, payLine(post.budget)]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="hire-post">
      <div className="hire-post__body">
        <span className="hire-post__title">{post.title}</span>
        <span className="hire-post__meta">{meta}</span>
        <div className="chip-row">
          {post.requirements.map((r) => (
            <RequirementChip
              key={r.key}
              name={r.name}
              must={r.must}
              weight={r.weight}
              minLevel={r.minLevel}
            />
          ))}
        </div>
      </div>
      <div className="hire-post__go">
        <button
          type="button"
          className="pf-btn pf-btn--primary"
          onClick={() => onStart(post.title)}
        >
          Search with this job
        </button>
        <span className="hire-note">The chat opens with this brief and searches.</span>
      </div>
    </div>
  );
}

/** Step 2 for the hiring lane (P12): start from a post, a pasted description, or the chat. */
function HiringStart(props: {
  subject: string;
  personas: Personas | null;
  /** Where a new chat goes: the chat itself with a key, Settings first without one. */
  go: (href: string) => void;
  ready: boolean;
}) {
  const company = props.personas?.companies.find((c) => c.id === props.subject);
  const posts = company?.jobs ?? [];
  const [start, setStart] = useState<Start | null>(null);
  const current: Start = start ?? (posts.length > 0 ? "job" : "chat");
  const [post, setPost] = useState<string | null>(null);
  const picked = post && posts.some((j) => j.id === post) ? post : (posts[0]?.id ?? null);
  const [text, setText] = useState("");
  const postId = useId();
  const pasteId = useId();

  const startFrom = (job: string | null, message: string) => {
    leaveFirst("hiring", props.subject, job, message);
    props.go(newChatHref("hiring", props.subject, job));
  };

  return (
    <section aria-label="Start from" className="hire-start">
      <span className="pf-eyebrow">Start from</span>
      <fieldset className="hire-starts">
        <legend className="pf-sr">Start from</legend>
        {STARTS.map((d) => {
          const off = d.id === "job" && posts.length === 0;
          return (
            <label
              key={d.id}
              className={cx(
                "hire-start__opt",
                current === d.id && "hire-start__opt--on",
                off && "hire-start__opt--off",
              )}
            >
              <input
                type="radio"
                name="start"
                className="pf-sr"
                value={d.id}
                checked={current === d.id}
                disabled={off}
                onChange={() => setStart(d.id)}
              />
              <span className="hire-start__head">
                <span className="hire-start__dot" aria-hidden="true" />
                <span className="hire-start__name">{d.name}</span>
              </span>
              <span className="hire-start__text">
                {off ? "No posts yet. Post one from the chat once the brief is ready." : d.text}
              </span>
            </label>
          );
        })}
      </fieldset>
      {current === "job" && picked ? (
        <div className="hire-panel">
          {posts.length > 1 ? (
            <label className="pf-field hire-panel__pick" htmlFor={postId}>
              <span className="pf-field__label">Which post</span>
              <select
                id={postId}
                className="pf-input"
                value={picked}
                onChange={(e) => setPost(e.target.value)}
              >
                {posts.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <PostCard
            id={picked}
            onStart={(title) => startFrom(picked, `Find builders for our ${title} post.`)}
          />
        </div>
      ) : null}
      {current === "paste" ? (
        <form
          className="hire-panel hire-paste"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) startFrom(null, text.trim());
          }}
        >
          <label className="pf-field" htmlFor={pasteId}>
            <span className="pf-field__label">The job description</span>
            <textarea
              id={pasteId}
              className="pf-input hire-paste__text"
              rows={9}
              maxLength={MAX_PASTE}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                "Senior Data Engineer\n\nRequirements\n- 5+ years building data pipelines\n- ClickHouse and Kafka in production\n\nNice to have\n- dbt\n\nHybrid from Berlin, full-time."
              }
            />
          </label>
          <div className="hire-paste__go">
            <button
              type="submit"
              className="pf-btn pf-btn--primary"
              disabled={!text.trim() || !props.ready}
            >
              Read it and start
            </button>
            <span className="hire-note">
              Pathfit first tells you what it read: must-haves, nice-to-haves, level, place and pay.
              It searches once you agree.
            </span>
          </div>
        </form>
      ) : null}
      {current === "chat" ? (
        <div className="hire-panel hire-chat">
          <div className="chat-who__say">
            <span className="pf-field__label">Try saying</span>
            <span className="chat-who__quote">
              "{suggestion("hiring", props.subject, props.personas)}"
            </span>
          </div>
          <button
            type="button"
            className="pf-btn pf-btn--primary chat-who__go"
            disabled={!props.ready}
            aria-busy={!props.ready}
            onClick={() => props.go(chatHref("hiring", props.subject))}
          >
            Start chat
          </button>
        </div>
      ) : null}
    </section>
  );
}

export function ChatStart() {
  const { query } = useLocation();
  const { settings, error: unread } = useSettings();
  const personas = useApi<Personas>("/api/personas");
  const people = personas.state === "ready" ? personas.data : null;
  const [lane, setLane] = useState<LaneId>(laneOf(query.get("lane")));
  const [who, setWho] = useState<Record<LaneId, string>>({
    ...DEFAULT_SUBJECT,
    ...(query.get("as") !== null ? { [laneOf(query.get("lane"))]: query.get("as") ?? "" } : {}),
  });
  const selectId = useId();
  const subject = who[lane];
  const options = whoOptions(lane, people);
  const held = Boolean(settings?.hasKey);
  // Until the settings are read, whether a key is held isn't known yet, and a click then would
  // send someone with a key to Settings. If they can't be read, Settings says why.
  const known = settings !== null || unread !== null;
  const href = chatHref(lane, subject);
  const start = held ? href : `/settings?next=${encodeURIComponent(href)}`;

  return (
    <main className="page">
      <ChatSteps at={2} keyHeld={held} />
      <div className="page-head">
        <h1 className="page-title">Start a chat</h1>
        <p className="page-lead">
          Each chat is a lane with its own tools. Whatever you confirm in one lane is in the graph
          for the others.
        </p>
      </div>
      {settings && !held ? (
        <Notice
          kind="error"
          code="no_key"
          action={
            <Link to={start} className="pf-btn pf-btn--primary">
              Add a key
            </Link>
          }
        />
      ) : null}
      <fieldset className="chat-lanes">
        <legend className="pf-sr">Lane</legend>
        {LANE_ORDER.map((id) => {
          const info = LANE_INFO[id];
          const checked = id === lane;
          return (
            <label key={id} className={cx("chat-lane", checked && "chat-lane--on")}>
              <input
                type="radio"
                name="lane"
                className="pf-sr"
                value={id}
                checked={checked}
                onChange={() => setLane(id)}
              />
              <span className="chat-lane__head">
                <span className="chat-lane__dot" aria-hidden="true" />
                <span className="chat-lane__name">{info.name}</span>
              </span>
              <span className="chat-lane__text">{info.text}</span>
              <span className="chat-lane__tools">
                Tools: <code>{info.tools}</code>
              </span>
            </label>
          );
        })}
      </fieldset>
      <section aria-label="Who you are" className="chat-who">
        <label className="pf-field chat-who__field" htmlFor={selectId}>
          <span className="pf-field__label">
            {lane === "hiring" ? "You are hiring for" : "You are"}
          </span>
          <select
            id={selectId}
            className="pf-input chat-who__select"
            value={subject}
            onChange={(e) => setWho((all) => ({ ...all, [lane]: e.target.value }))}
          >
            {options.length === 0 || (people === null && subject) ? (
              <option value={subject}>{subject || "Loading…"}</option>
            ) : null}
            {options.map((o) => (
              <option key={o.id || "new"} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        {lane === "hiring" ? (
          <span className="hire-count">
            {subject
              ? postsLine(people?.companies.find((c) => c.id === subject)?.jobs.length ?? 0)
              : "No posts yet"}
          </span>
        ) : (
          <>
            <div className="chat-who__say">
              <span className="pf-field__label">Try saying</span>
              <span className="chat-who__quote">"{suggestion(lane, subject, people)}"</span>
            </div>
            <button
              type="button"
              className="pf-btn pf-btn--primary chat-who__go"
              disabled={!known}
              aria-busy={!known}
              onClick={() => navigate(start)}
            >
              Start chat
            </button>
          </>
        )}
      </section>
      {lane === "hiring" ? (
        <HiringStart
          key={subject}
          subject={subject}
          personas={people}
          ready={known}
          go={(href) => navigate(held ? href : `/settings?next=${encodeURIComponent(href)}`)}
        />
      ) : null}
      {personas.state === "error" ? <Notice kind="error" code={personas.error.code} /> : null}
      <EarlierChats personas={people} />
    </main>
  );
}
