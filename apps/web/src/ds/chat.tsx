// Chat parts of the design system (D-047): the confirmation card with its station diff, and a
// chat turn with its tool activity.
import type { ReactNode } from "react";
import { cx } from "./cx.ts";
import { Button } from "./parts.tsx";
import { Node } from "./route.tsx";

export interface DiffStation {
  name: string;
  change: "new" | "kept";
  caption?: string;
}

function StationDiff({ origin, stations }: { origin: string; stations: DiffStation[] }) {
  const added = stations.filter((s) => s.change === "new").map((s) => s.name);
  return (
    <div
      className="pf-confirm__map"
      role="img"
      aria-label={`${origin}'s line${added.length ? `, adding ${added.join(" and ")}` : ""}`}
    >
      <div className="pf-route__line">
        <Node kind="origin" name={origin} />
        {stations.map((s) => [
          <span key={`s-${s.name}`} className="pf-seg" aria-hidden="true">
            <span className="pf-seg__line pf-seg__line--held" />
          </span>,
          <Node
            key={`n-${s.name}`}
            kind={s.change === "new" ? "added" : "station"}
            name={s.name}
            caption={s.caption ?? (s.change === "new" ? "new" : null)}
          />,
        ])}
      </div>
    </div>
  );
}

export interface CardClaim {
  name: string;
  level: number;
  years: number;
  basis: string;
  before: { level: number; years: number } | null;
}

export interface ConfirmationCardProps {
  title: string;
  changes: string[];
  claims?: CardClaim[];
  origin?: string;
  stations?: DiffStation[];
  state?: "pending" | "confirmed" | "rejected" | "expired";
  expires?: string;
  confirmLabel?: string;
  src?: string;
  busy?: boolean;
  /** A picture of a card, as on the landing page: the buttons are drawn but do nothing (Q-004). */
  sample?: boolean;
  onConfirm?: () => void;
  onReject?: () => void;
}

export function ConfirmationCard(props: ConfirmationCardProps) {
  const state = props.state ?? "pending";
  const eyebrow =
    state === "pending"
      ? "Confirm to save"
      : state === "confirmed"
        ? "Saved"
        : state === "expired"
          ? "Expired"
          : "Not saved";
  return (
    <section
      className={cx("pf-confirm", `pf-confirm--${state === "expired" ? "rejected" : state}`)}
      aria-label={props.title}
    >
      <header className="pf-confirm__head">
        <span className="pf-eyebrow">{eyebrow}</span>
        <h3 className="pf-confirm__title">{props.title}</h3>
      </header>
      {props.stations && props.stations.length > 0 ? (
        <StationDiff origin={props.origin ?? ""} stations={props.stations} />
      ) : null}
      <ul className="pf-confirm__changes">
        {props.changes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      {props.claims && props.claims.length > 0 ? (
        <table className="pf-confirm__claims">
          <thead>
            <tr>
              <th>Skill</th>
              <th>Before</th>
              <th>After</th>
            </tr>
          </thead>
          <tbody>
            {props.claims.map((c) => (
              <tr key={c.name}>
                <td>{c.name}</td>
                <td>{c.before ? `level ${c.before.level} · ${c.before.years} y` : "new"}</td>
                <td className="pf-confirm__after">
                  level {c.level} · {c.years} y{c.basis === "stated" ? " (stated)" : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {state === "pending" ? (
        <footer className="pf-confirm__actions">
          {props.sample ? (
            <>
              <span className="pf-btn pf-btn--primary pf-btn--drawn" aria-hidden="true">
                {props.confirmLabel ?? "Confirm"}
              </span>
              <span className="pf-btn pf-btn--quiet pf-btn--drawn" aria-hidden="true">
                Reject
              </span>
            </>
          ) : (
            <>
              <Button variant="primary" onClick={props.onConfirm} disabled={props.busy}>
                {props.confirmLabel ?? "Confirm"}
              </Button>
              <Button variant="quiet" onClick={props.onReject} disabled={props.busy}>
                Reject
              </Button>
            </>
          )}
          {props.expires ? <span className="pf-confirm__expires">{props.expires}</span> : null}
        </footer>
      ) : (
        <footer className="pf-confirm__done">
          {state === "confirmed"
            ? "Saved. Every fact carries "
            : state === "expired"
              ? "This card expired. Nothing was written."
              : "Nothing was written."}
          {state === "confirmed" && props.src ? <code className="pf-id">{props.src}</code> : null}
        </footer>
      )}
    </section>
  );
}

const TOOL_STATUS: Record<string, string> = {
  running: "running",
  completed: "done",
  rejected: "refused",
  failed: "failed",
  pending: "waiting for you",
  cancelled: "cancelled",
  interrupted: "interrupted",
};

export interface ToolLine {
  name: string;
  status: string;
  text?: string | null;
}

export interface ChatTurnProps {
  speaker: "user" | "assistant";
  text?: string;
  tools?: ToolLine[];
  children?: ReactNode;
}

function bold(text: string, at: string): ReactNode[] {
  return text
    .split(/\*\*([^*\n]+)\*\*/g)
    .map((part, i) =>
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one string, in order.
      i % 2 === 1 ? <strong key={`${at}-${i}`}>{part}</strong> : part,
    )
    .filter((part) => part !== "");
}

/** A line the model wrote as a list item: "- ", "* " or "• " at its start. */
const ITEM = /^\s*[-*•]\s+/;
/** A line the model wrote as a markdown heading ("### Projects"), shown as a bold line (Q-026). */
const HEAD = /^\s{0,3}#{1,6}\s+/;

/** A model's text with its **bold** kept as bold, its "- " lines as list items and its "#"
 * headings as bold lines; everything else stays plain text (the turn keeps line breaks with
 * pre-wrap). */
export function richText(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let plain: string[] = [];
  const flush = (at: number) => {
    if (plain.length > 0) out.push(...bold(plain.join("\n"), `t${at}`));
    plain = [];
  };
  text.split("\n").forEach((line, i) => {
    if (HEAD.test(line)) {
      flush(i);
      out.push(
        // biome-ignore lint/suspicious/noArrayIndexKey: the lines of one string, in order.
        <span key={`h${i}`} className="pf-turn__head">
          {line.replace(HEAD, "").replaceAll("**", "")}
        </span>,
      );
      return;
    }
    if (!ITEM.test(line)) {
      plain.push(line);
      return;
    }
    flush(i);
    out.push(
      // biome-ignore lint/suspicious/noArrayIndexKey: the lines of one string, in order.
      <span key={`i${i}`} className="pf-turn__item">
        {bold(line.replace(ITEM, ""), `i${i}`)}
      </span>,
    );
  });
  flush(-1);
  return out;
}

export function ChatTurn(props: ChatTurnProps) {
  if (props.speaker === "user") {
    return (
      <div className="pf-turn pf-turn--user">
        <p className="pf-turn__text">{props.text}</p>
      </div>
    );
  }
  return (
    <div className="pf-turn pf-turn--assistant">
      <span className="pf-eyebrow">Pathfit</span>
      {props.tools && props.tools.length > 0 ? (
        <ol className="pf-tools">
          {props.tools.map((t, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a turn's tool lines only append, never reorder.
            <li key={`${t.name}-${i}`} className={`pf-tools__item pf-tools__item--${t.status}`}>
              <span className="pf-tools__dot" aria-hidden="true" />
              <code className="pf-tools__name">{t.name}</code>
              <span className="pf-tools__status">{TOOL_STATUS[t.status] ?? t.status}</span>
              {t.text ? <span className="pf-tools__text">{t.text}</span> : null}
            </li>
          ))}
        </ol>
      ) : null}
      {props.text ? <p className="pf-turn__text">{richText(props.text)}</p> : null}
      {props.children}
    </div>
  );
}
