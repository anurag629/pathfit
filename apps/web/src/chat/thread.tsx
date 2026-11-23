// A chat's turns as the screen draws them: the user's messages, the model's turns with their tool
// lines, each call's cards, and notes for errors and stops. The chat and the replay share it, so
// a recorded session looks exactly like the chat that made it.
import { Fragment } from "react";
import { ChatTurn } from "../ds/chat.tsx";
import { Notice } from "../ds/notice.tsx";
import { Link } from "../router.tsx";
import { ConfirmView, ExplanationCard, JobPostedCard, JobsCard, ResultsCard } from "./cards.tsx";
import { type ChatCall, type ChatItem, latestCard, toolLine } from "./model.ts";

export type Answer = (call: ChatCall, decision: "confirm" | "reject") => void;

export function CallCards(props: {
  calls: ChatCall[];
  job: string;
  busy: boolean;
  onAnswer: Answer;
  /** The chat these cards sit in; the replay has none to go back to. */
  session?: string | null | undefined;
}) {
  return (
    <>
      {props.calls.map((call) => (
        <Fragment key={call.callId}>
          {call.confirmation ? (
            <ConfirmView call={call} busy={props.busy} onAnswer={props.onAnswer} />
          ) : null}
          {call.cards.map((card, i) => {
            const key = `${call.callId}-${i}`;
            if (card.kind === "results")
              return <ResultsCard key={key} card={card} session={props.session} />;
            if (card.kind === "jobs")
              return <JobsCard key={key} card={card} session={props.session} />;
            if (card.kind === "explanation")
              return <ExplanationCard key={key} card={card} job={props.job} />;
            if (card.kind === "job_posted")
              return <JobPostedCard key={key} card={card} session={props.session} />;
            return null;
          })}
        </Fragment>
      ))}
    </>
  );
}

/** The job a hiring chat is about, from the brief it saved, for the explanation cards. */
export function jobTitleOf(items: ChatItem[]): string {
  const brief = latestCard(items, "brief");
  return String((brief?.brief as { title?: string } | undefined)?.title ?? "the brief");
}

export function Thread(props: {
  items: ChatItem[];
  busy: boolean;
  onAnswer: Answer;
  session?: string | null | undefined;
}) {
  const job = jobTitleOf(props.items);
  return (
    <>
      {props.items.map((item, i) => {
        const key = `${i}-${item.kind}`;
        if (item.kind === "user") return <ChatTurn key={key} speaker="user" text={item.text} />;
        if (item.kind === "note") {
          return item.tone === "error" ? (
            <Notice
              key={key}
              kind="error"
              code={item.code ?? "internal"}
              detail={item.text}
              action={
                item.code?.startsWith("provider") ? (
                  <Link
                    to={`/settings?next=${encodeURIComponent(window.location.pathname)}`}
                    className="pf-btn pf-btn--quiet"
                  >
                    Open Settings
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <p key={key} className="chat-note">
              {item.text}
            </p>
          );
        }
        return (
          <Fragment key={key}>
            <ChatTurn
              speaker="assistant"
              text={item.text}
              tools={item.calls.map((c) => ({ name: c.name, status: c.status, text: toolLine(c) }))}
            />
            <CallCards
              calls={item.calls}
              job={job}
              busy={props.busy}
              onAnswer={props.onAnswer}
              session={props.session}
            />
          </Fragment>
        );
      })}
    </>
  );
}
