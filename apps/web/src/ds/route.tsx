// The map: a requirement's route from the builder (origin dot) through stations to the
// requirement (terminus). Ported from the approved design system (D-047). Tiers differ in line
// pattern as well as colour, so the map reads without colour (P08.AC2).
import type { Tier } from "@pathfit/contracts";
import { cx } from "./cx.ts";

export interface RouteRequirement {
  name: string;
  must: boolean;
  minLevel: number;
  weight?: number;
}

export interface RouteEvidence {
  id?: string;
  kind: "project" | "role";
  title: string;
  from: string;
  to: string | null;
  src?: string;
}

export interface RouteProps {
  requirement: RouteRequirement;
  tier: Tier;
  /** The skill the builder holds that reaches the requirement (the neighbour, for a near miss). */
  via?: { name: string } | null;
  /** Stations between the origin and the terminus, when there is more than one. */
  steps?: string[];
  claim?: { level: number; years: number } | null;
  evidence?: RouteEvidence[];
  /** The near-miss sentence exactly as the ranker wrote it. */
  sentence?: string | null;
  note?: string | null;
  /** The builder's name at the origin dot. */
  origin?: string;
  compact?: boolean;
  /** The route just changed from a confirmed card: draw it in once and tag it "new". */
  fresh?: boolean;
  onStation?: (name: string) => void;
  onSource?: (src: string) => void;
}

type SegmentKind = "held" | "implies" | "near" | "missing";
type NodeKind = "origin" | "station" | "interchange" | "neighbour" | "added";

function Segment({ kind }: { kind: SegmentKind }) {
  return (
    <span className="pf-seg" aria-hidden="true">
      <span className={`pf-seg__line pf-seg__line--${kind}`} />
    </span>
  );
}

function StationName(props: {
  className: string;
  name?: string | null | undefined;
  onSelect?: ((name: string) => void) | undefined;
}) {
  const { className, name, onSelect } = props;
  if (!name) return null;
  if (!onSelect) return <span className={className}>{name}</span>;
  return (
    <button
      type="button"
      className={cx(className, "pf-link")}
      title={`Open ${name} in the explorer`}
      onClick={() => onSelect(name)}
    >
      {name}
    </button>
  );
}

export function Node(props: {
  kind: NodeKind;
  name?: string | null;
  caption?: string | null;
  onSelect?: ((name: string) => void) | undefined;
}) {
  return (
    <span className={`pf-node pf-node--${props.kind}`}>
      <span className="pf-node__mark">
        <span className="pf-node__shape" />
      </span>
      <StationName className="pf-node__name" name={props.name} onSelect={props.onSelect} />
      {props.caption ? <span className="pf-node__caption">{props.caption}</span> : null}
    </span>
  );
}

export function claimCaption(claim?: { level: number; years: number } | null): string | null {
  return claim ? `level ${claim.level} · ${claim.years} y` : null;
}

function span(from: string, to: string | null): string {
  return `${from} to ${to ?? "now"}`;
}

export function Route(props: RouteProps) {
  const { tier, via = null, claim = null, requirement: req } = props;
  const steps = props.steps ?? (via && tier !== "direct" ? [via.name] : []);
  const select = props.onStation;
  const parts = [<Node key="o" kind="origin" name={props.origin ?? null} onSelect={select} />];
  if (tier === "missing") {
    parts.push(<Segment key="s" kind="missing" />);
  } else if (tier === "direct") {
    parts.push(<Segment key="s" kind="held" />);
  } else {
    steps.forEach((name, i) => {
      const first = i === 0;
      parts.push(<Segment key={`s-${name}`} kind={first ? "held" : "implies"} />);
      parts.push(
        <Node
          key={`n-${name}`}
          kind={tier === "implies" ? "interchange" : tier === "alias" ? "station" : "neighbour"}
          name={name}
          caption={first ? claimCaption(claim) : null}
          onSelect={select}
        />,
      );
    });
    parts.push(
      <Segment
        key="last"
        kind={tier === "near_miss" ? "near" : tier === "implies" ? "implies" : "held"}
      />,
    );
  }
  const reached = tier === "direct" || tier === "alias" || tier === "implies";
  const meta = [
    req.must ? "Must have" : "Nice to have",
    req.minLevel > 1 ? `level ${req.minLevel}+` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const outcome =
    tier === "direct"
      ? claimCaption(claim)
      : tier === "implies"
        ? `through ${steps[0] ?? ""}`
        : tier === "alias"
          ? `as ${steps[0] ?? ""}`
          : tier === "near_miss"
            ? "one skill away"
            : "no route";
  const evidence = props.evidence ?? [];
  return (
    // biome-ignore lint/a11y/useSemanticElements: a route groups its stations; it isn't a form, so <fieldset> would be wrong.
    <div
      className={cx(
        "pf-route",
        `pf-route--${tier}`,
        props.compact && "pf-route--compact",
        props.fresh && "pf-route--fresh",
      )}
      role="group"
      aria-label={`${req.name}: ${tier === "near_miss" ? "near miss" : tier}`}
    >
      <div className="pf-route__line">
        {parts}
        <span
          className={cx("pf-terminus", reached ? "pf-terminus--reached" : "pf-terminus--open")}
          aria-hidden="true"
        />
      </div>
      <div className="pf-route__end">
        <StationName className="pf-route__req" name={req.name} onSelect={select} />
        <span className="pf-route__meta">{meta}</span>
        <span className={cx("pf-route__outcome", `pf-route__outcome--${tier}`)}>
          {outcome}
          {props.fresh ? <span className="pf-new">new</span> : null}
        </span>
      </div>
      {props.sentence ? <p className="pf-route__sentence">{props.sentence}</p> : null}
      {props.note ? <p className="pf-route__note">{props.note}</p> : null}
      {evidence.length > 0 && !props.compact ? (
        <ul className="pf-platform">
          {evidence.map((e, i) => (
            <li key={e.id ?? i}>
              <span className="pf-platform__kind">{e.kind}</span>
              <span className="pf-platform__title">{e.title}</span>
              <span className="pf-platform__dates">{span(e.from, e.to)}</span>
              {e.src?.startsWith("exec:") ? (
                props.onSource ? (
                  <button
                    type="button"
                    className="pf-platform__chat pf-link"
                    title={`Open the chat turn that wrote this: ${e.src}`}
                    onClick={() => props.onSource?.(e.src as string)}
                  >
                    from chat
                  </button>
                ) : (
                  <span className="pf-platform__chat" title={e.src}>
                    from chat
                  </span>
                )
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export interface RouteMapProps {
  builder: string;
  job: string;
  requirements: RouteProps[];
  onStation?: (name: string) => void;
  onSource?: (src: string) => void;
}

/** Every route of one match, ending on the job. */
export function RouteMap(props: RouteMapProps) {
  return (
    <section className="pf-map" aria-label={`Routes from ${props.builder} to ${props.job}`}>
      <header className="pf-map__head">
        <span className="pf-eyebrow">Routes</span>
        <span className="pf-map__title">
          <span className="pf-map__from">{props.builder}</span>
          <span className="pf-map__arrow" aria-hidden="true" />
          <span className="pf-map__to">{props.job}</span>
        </span>
      </header>
      <div className="pf-map__routes">
        {props.requirements.map((r) => (
          <Route
            key={r.requirement.name}
            {...r}
            {...(props.onStation ? { onStation: props.onStation } : {})}
            {...(props.onSource ? { onSource: props.onSource } : {})}
          />
        ))}
      </div>
    </section>
  );
}
