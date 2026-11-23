// The Cypher behind a view, folded under it: the query's name, rows and time as the server ran
// it, then the query. Relationship types take their route colours, so the query reads like the
// map's legend. Ported from the design system (D-047).
import type { ReactNode } from "react";

const CYPHER =
  /(\/\/[^\n]*)|('(?:[^'\\]|\\.)*')|(\$[A-Za-z_][A-Za-z0-9_]*)|(:[A-Z][A-Z_]+)\b|(:[A-Z][A-Za-z]+)\b|\b(MATCH|OPTIONAL|WHERE|RETURN|UNION|WITH|UNWIND|ORDER|BY|LIMIT|AS|IN|AND|OR|NOT|CALL|YIELD|DISTINCT|CASE|WHEN|THEN|ELSE|END|IS|NULL|COUNT|count|collect|SEARCH|VECTOR|INDEX|FOR|SCORE)\b/g;

const REL_CLASS: Record<string, string> = {
  ":IMPLIES": "implies",
  ":RELATED_TO": "near",
  ":ALIAS_OF": "held",
  ":HAS_SKILL": "held",
  ":USES": "held",
};

/** Cypher as spans: keywords, labels, relationship types in their route colour, parameters. */
export function highlight(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(CYPHER)) {
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    const kind = m[1]
      ? "comment"
      : m[2]
        ? "string"
        : m[3]
          ? "param"
          : m[4]
            ? `rel pf-cy--${REL_CLASS[m[4]] ?? "other"}`
            : m[5]
              ? "label"
              : "keyword";
    out.push(
      <span key={i++} className={`pf-cy pf-cy--${kind}`}>
        {m[0]}
      </span>,
    );
    last = at + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export interface QueryFoldProps {
  name: string;
  cypher: string;
  rows?: number | null;
  ms?: number | null;
  params?: string;
  note?: string;
  title?: string;
  open?: boolean;
}

export function QueryFold(props: QueryFoldProps) {
  const stats = [
    props.rows != null ? `${props.rows} ${props.rows === 1 ? "row" : "rows"}` : null,
    props.ms != null ? `${props.ms} ms` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <details className="pf-query" open={props.open}>
      <summary className="pf-query__head">
        <span className="pf-query__mark" aria-hidden="true" />
        <span className="pf-query__title">{props.title ?? "The Cypher behind this"}</span>
        <code className="pf-query__name">{props.name}</code>
        {stats ? <span className="pf-query__stats">{stats}</span> : null}
      </summary>
      <div className="pf-query__body">
        {props.note ? <p className="pf-query__note">{props.note}</p> : null}
        {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a long query scrolls sideways, and a keyboard can only scroll a block that takes focus (WCAG 2.1.1, axe scrollable-region-focusable) */}
        <pre className="pf-query__code" tabIndex={0}>
          <code>{highlight(props.cypher)}</code>
        </pre>
        {props.params ? (
          <p className="pf-query__params">
            <span className="pf-eyebrow">Parameters</span>
            <code>{props.params}</code>
          </p>
        ) : null}
      </div>
    </details>
  );
}
