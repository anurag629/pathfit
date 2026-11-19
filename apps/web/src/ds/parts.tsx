// Small parts of the design system (D-047): label pills, flag and requirement chips, buttons,
// and the match row with its route strip.
import type { Label, Tier } from "@pathfit/contracts";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx.ts";

const LABEL_TEXT: Record<Label, string> = {
  "strong match": "Strong match",
  match: "Match",
  "near miss": "Near miss",
  partial: "Partial",
};

export function LabelPill({ label }: { label: Label }) {
  return <span className={`pf-pill pf-pill--${label.replace(" ", "-")}`}>{LABEL_TEXT[label]}</span>;
}

export function FlagChip({ children }: { children: ReactNode }) {
  return (
    <span className="pf-flag">
      <span className="pf-flag__mark" aria-hidden="true" />
      {children}
    </span>
  );
}

export interface RequirementChipProps {
  name: string;
  must: boolean;
  weight?: number;
  minLevel?: number;
  onRemove?: () => void;
}

export function RequirementChip(props: RequirementChipProps) {
  const weight = props.weight ?? 1;
  return (
    <span className={cx("pf-req", props.must ? "pf-req--must" : "pf-req--nice")}>
      <span className="pf-req__terminus" aria-hidden="true" />
      <span className="pf-req__name">{props.name}</span>
      <span className="pf-req__weight" title={`weight ${weight} of 3`}>
        {[1, 2, 3].map((i) => (
          <span key={i} className={cx("pf-req__dot", i <= weight && "pf-req__dot--on")} />
        ))}
      </span>
      {(props.minLevel ?? 1) > 1 ? <span className="pf-req__level">L{props.minLevel}+</span> : null}
      {props.must ? <span className="pf-sr">must have</span> : null}
      {props.onRemove ? (
        <button
          type="button"
          className="pf-req__remove"
          onClick={props.onRemove}
          aria-label={`Remove ${props.name}`}
        >
          ×
        </button>
      ) : null}
    </span>
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "quiet" | "ghost";
}

export function Button({ variant = "quiet", className, type = "button", ...rest }: ButtonProps) {
  return <button type={type} className={cx("pf-btn", `pf-btn--${variant}`, className)} {...rest} />;
}

export interface StripItem {
  name: string;
  tier: Tier;
  via: string | null;
}

/** A match's must-haves as short line pieces. */
export function RouteStrip({ must }: { must: StripItem[] }) {
  return (
    <ul className="pf-strip" aria-label="Must-haves">
      {must.map((m) => (
        <li key={m.name} className={`pf-strip__item pf-strip__item--${m.tier}`}>
          <span className="pf-strip__line" aria-hidden="true" />
          <span className="pf-strip__name">{m.name}</span>
          {m.via && m.tier !== "direct" ? (
            <span className="pf-strip__via">
              {(m.tier === "near_miss" ? "near: " : "via ") + m.via}
            </span>
          ) : m.tier === "missing" ? (
            <span className="pf-strip__via">no route</span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export interface MatchRowProps {
  rank: number;
  builder: { name: string; headline: string; city: string; country: string };
  label: Label;
  score: number;
  must: StripItem[];
  overlapHours?: number | null;
  flags?: string[];
  nearMisses?: string[];
  selected?: boolean;
  /** Makes the row a button that selects the match. */
  onSelect?: () => void;
}

export function MatchRow(props: MatchRowProps) {
  const b = props.builder;
  const body = (
    <>
      <span className="pf-match__rank">{props.rank}</span>
      <div className="pf-match__body">
        <div className="pf-match__top">
          <div className="pf-match__who">
            <span className="pf-match__name">{b.name}</span>
            <span className="pf-match__headline">{b.headline}</span>
            <span className="pf-match__place">
              {b.city}, {b.country}
              {props.overlapHours != null ? ` · ${props.overlapHours} h overlap` : ""}
            </span>
          </div>
          <div className="pf-match__verdict">
            <LabelPill label={props.label} />
            <span className="pf-match__score">{props.score}</span>
          </div>
        </div>
        <RouteStrip must={props.must} />
        {(props.nearMisses ?? []).map((t) => (
          <p key={t} className="pf-match__near">
            {t}
          </p>
        ))}
        {props.flags && props.flags.length > 0 ? (
          <div className="pf-match__flags">
            {props.flags.map((f) => (
              <FlagChip key={f}>{f}</FlagChip>
            ))}
          </div>
        ) : null}
      </div>
    </>
  );
  const className = cx(
    "pf-match",
    props.selected && "pf-match--selected",
    props.onSelect && "pf-match--button",
  );
  return props.onSelect ? (
    <button
      type="button"
      className={className}
      aria-pressed={props.selected ?? false}
      onClick={props.onSelect}
    >
      {body}
    </button>
  ) : (
    <article className={className} aria-current={props.selected ? "true" : undefined}>
      {body}
    </article>
  );
}
