// Where vector search's top builders land when Pathfit ranks by route. Left: vector rank.
// Right: the top by route. Anyone past `limit` drops into the list below with the ranker's
// reason. Ported from the design system (D-047).
import type { Label } from "@pathfit/contracts";
import { cx } from "./cx.ts";

export interface SlopeRow {
  id: string;
  name: string;
  /** Rank by vector similarity. */
  from: number;
  /** Rank by route; null when the ranker didn't recall the builder. */
  to: number | null;
  label: Label | null;
  why?: string | null;
}

export interface RankSlopeProps {
  rows: SlopeRow[];
  top: { rank: number; name: string }[];
  limit?: number;
  focus?: string[];
  leftTitle?: string;
  rightTitle?: string;
  summary?: string;
  caption?: string;
}

const LINE: Record<Label, string> = {
  "strong match": "strong",
  match: "match",
  "near miss": "near",
  partial: "partial",
};

const W = 880;
const X_LEFT = 228;
const X_RIGHT = 560;
const HEAD = 44;
const ROW = 30;

export function RankSlope(props: RankSlopeProps) {
  const limit = props.limit ?? 10;
  const focus = props.focus ?? null;
  const leftTitle = props.leftTitle ?? "Vector search alone";
  const rightTitle = props.rightTitle ?? "Pathfit";
  const yOf = (rank: number) => HEAD + (rank - 0.5) * ROW;
  const below = props.rows
    .filter((r) => r.to === null || r.to > limit)
    .sort((a, b) => (a.to ?? Number.MAX_SAFE_INTEGER) - (b.to ?? Number.MAX_SAFE_INTEGER));
  const gutter = HEAD + limit * ROW + 30;
  const gy = (i: number) => gutter + 26 + i * 28;
  const height = below.length ? gy(below.length - 1) + 18 : HEAD + limit * ROW + 12;
  const fromVector = new Set(props.rows.map((r) => r.to));
  const dim = (id: string) => focus !== null && !focus.includes(id);
  const kind = (r: SlopeRow) => (r.label ? LINE[r.label] : "partial");

  return (
    <figure className="pf-slope">
      <svg
        viewBox={`0 0 ${W} ${height}`}
        role="img"
        aria-label={props.summary ?? `${leftTitle} against ${rightTitle}, top ${limit}`}
      >
        <text x={0} y={16} className="pf-slope__head">
          {leftTitle}
        </text>
        <text x={X_RIGHT - 6} y={16} className="pf-slope__head">
          {rightTitle}
        </text>
        <line x1={0} x2={W} y1={28} y2={28} className="pf-slope__rule" />
        {props.rows.map((r) => {
          const y1 = yOf(r.from);
          const y2 = r.to !== null && r.to <= limit ? yOf(r.to) : gy(below.indexOf(r));
          const d = `M${X_LEFT} ${y1} C${X_LEFT + 140} ${y1}, ${X_RIGHT - 140} ${y2}, ${X_RIGHT} ${y2}`;
          return (
            <path
              key={`l-${r.id}`}
              d={d}
              className={cx(
                "pf-slope__line",
                `pf-slope__line--${kind(r)}`,
                focus && (dim(r.id) ? "pf-slope__line--dim" : "pf-slope__line--focus"),
              )}
            />
          );
        })}
        {[...props.rows]
          .sort((a, b) => a.from - b.from)
          .map((r) => {
            const y = yOf(r.from);
            return (
              <g key={`a-${r.id}`} className={dim(r.id) ? "pf-slope__row--dim" : undefined}>
                <text x={24} y={y + 5} textAnchor="end" className="pf-slope__rank">
                  {r.from}
                </text>
                <text x={36} y={y + 5} className="pf-slope__name">
                  {r.name}
                </text>
                <circle cx={X_LEFT} cy={y} r={5} className="pf-slope__dot" />
              </g>
            );
          })}
        {props.top.map((t) => {
          const y = yOf(t.rank);
          const other = !fromVector.has(t.rank);
          return (
            <g key={`b-${t.rank}`}>
              <circle
                cx={X_RIGHT}
                cy={y}
                r={5}
                className={cx("pf-slope__dot", other && "pf-slope__dot--other")}
              />
              <text x={X_RIGHT + 34} y={y + 5} textAnchor="end" className="pf-slope__rank">
                {t.rank}
              </text>
              <text
                x={X_RIGHT + 44}
                y={y + 5}
                className={cx("pf-slope__name", other && "pf-slope__name--other")}
              >
                {t.name}
              </text>
            </g>
          );
        })}
        {below.length > 0 ? (
          <text x={X_RIGHT - 6} y={gutter} className="pf-slope__head">
            Further down in {rightTitle}
          </text>
        ) : null}
        {below.map((r, i) => {
          const y = gy(i);
          return (
            <g key={`c-${r.id}`} className={dim(r.id) ? "pf-slope__row--dim" : undefined}>
              <circle
                cx={X_RIGHT}
                cy={y}
                r={5}
                className={`pf-slope__dot pf-slope__dot--${kind(r)}`}
              />
              <text x={X_RIGHT + 14} y={y + 5} className="pf-slope__name">
                <tspan className="pf-slope__rank">
                  {r.to === null ? "not ranked " : `#${r.to} `}
                </tspan>
                {r.name}
                {r.why ? (
                  <tspan className="pf-slope__why" dx={10}>
                    {r.label === "partial" ? `partial: ${r.why}` : r.why}
                  </tspan>
                ) : null}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="pf-slope__key">
        <span className="pf-slope__keyitem">
          <span className="pf-slope__swatch pf-slope__swatch--strong" />
          Strong match
        </span>
        <span className="pf-slope__keyitem">
          <span className="pf-slope__swatch pf-slope__swatch--match" />
          Match
        </span>
        <span className="pf-slope__keyitem">
          <span className="pf-slope__swatch pf-slope__swatch--partial" />
          Partial: a must-have has no route
        </span>
        <span className="pf-slope__keyitem">
          <span className="pf-slope__ring" />
          Not in vector search's top {limit}
        </span>
        {props.caption ? <span className="pf-slope__caption">{props.caption}</span> : null}
      </figcaption>
    </figure>
  );
}
