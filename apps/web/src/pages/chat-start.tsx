// P08.T04: the chat picker, step 2 of starting a chat (D-045). Pick a lane and who to act as; the
// chat opens empty and the session is created with the first message.
import type { LaneId, SessionSummary } from "@pathfit/contracts";
import { useId, useState } from "react";
import { useApi } from "../api.ts";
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
      </section>
      {personas.state === "error" ? <Notice kind="error" code={personas.error.code} /> : null}
      <EarlierChats personas={people} />
    </main>
  );
}
