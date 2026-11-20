// The explorer's side panel: the selected fact or node with its properties, where it came from
// (the user's sentence for a chat-written fact, the dataset for seed data), and the Cypher behind
// the lane's context, as the lane reads it now (video beat 4).
import type {
  ContextView,
  GraphEdge,
  GraphNode,
  LaneId,
  Neighbourhood,
  Profile,
  ProvenanceView,
  QueryText,
} from "@pathfit/contracts";
import { useApi } from "../api.ts";
import { LANE_INFO, laneOf } from "../chat/lanes.ts";
import { Notice } from "../ds/notice.tsx";
import { QueryFold } from "../ds/query.tsx";
import { Link } from "../router.tsx";
import { fromChat, nameOf, span } from "./graph.ts";

export type From = "replay" | null;
const fromParam = (from: From) => (from === "replay" ? "&from=replay" : "");

// Properties as plain facts ------------------------------------------------------------------------

/** Properties the panel shows elsewhere, or never: names, keys, sources and stored JSON. */
const HIDDEN = new Set([
  "id",
  "key",
  "name",
  "title",
  "src",
  "last_src",
  "basis",
  "from",
  "to",
  "session",
  "cards_json",
  "preview_json",
  "payload_json",
  "payload_hash",
  "args_json",
  "text",
  "seq",
]);

const NAMES: Record<string, string> = {
  last_used: "Last used",
  must_have: "Must-have",
  min_level: "Level asked",
  weekly_hours: "Hours a week",
  notice_weeks: "Notice (weeks)",
  work_modes: "Work modes",
  as_of: "As of",
  result_text: "Result",
  started_at: "Started",
  finished_at: "Finished",
  expires_at: "Expires",
  created_at: "Created",
  is_error: "Error",
};

function show(value: unknown): string {
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (Array.isArray(value)) return value.map(show).join(", ");
  if (value !== null && typeof value === "object") return JSON.stringify(value);
  const text = String(value);
  return text.length > 280 ? `${text.slice(0, 280)}…` : text;
}

export function factsOf(props: Record<string, unknown>): [string, string][] {
  const out: [string, string][] = [];
  if (props.level !== undefined) {
    const basis =
      props.basis === "evidence" ? ", from dated work" : props.basis === "stated" ? ", stated" : "";
    out.push(["Level", `${show(props.level)}${basis}`]);
  }
  const when = span(props.from, props.to);
  if (when) out.push(["When", when]);
  for (const [k, v] of Object.entries(props)) {
    if (k === "level" || HIDDEN.has(k) || v === null || v === undefined || v === "") continue;
    const name = NAMES[k] ?? `${k.charAt(0).toUpperCase()}${k.slice(1).replaceAll("_", " ")}`;
    out.push([name, show(v)]);
  }
  return out;
}

function Facts({ props }: { props: Record<string, unknown> }) {
  const facts = factsOf(props);
  if (facts.length === 0) return null;
  return (
    <dl className="explorer-facts">
      {facts.map(([k, v]) => (
        <div key={k} className={v.length > 28 ? "explorer-facts__wide" : undefined}>
          <dt className="pf-eyebrow">{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

// Where a fact came from -------------------------------------------------------------------------

export function Origin({ src, from }: { src: string; from: From }) {
  const view = useApi<ProvenanceView>(
    `/api/provenance?src=${encodeURIComponent(src)}${fromParam(from)}`,
  );
  if (view.state === "loading") return null;
  if (view.state === "error") return <Notice kind="error" code={view.error.code} />;
  const { origin, source } = view.data;
  if (origin) {
    return (
      <div className="explorer-origin">
        <span className="pf-eyebrow explorer-origin__eyebrow">Where it came from</span>
        <blockquote className="results-quote">"{origin.user_text}"</blockquote>
        <span className="explorer-origin__meta">
          Turn {origin.turn} of a chat. <code className="explorer-origin__tool">{origin.tool}</code>
          , {origin.status === "completed" ? "confirmed and saved" : origin.status}.
        </span>
        {from === "replay" ? (
          <Link to={`/replay?exec=${encodeURIComponent(src)}`}>Open this turn in the replay</Link>
        ) : (
          <Link to={`/chat/${origin.session}`}>Open that chat</Link>
        )}
      </div>
    );
  }
  if (source) {
    const p = source.props;
    const datasets = Array.isArray(p.datasets) ? p.datasets.map(String) : [];
    return (
      <div className="explorer-origin">
        <span className="pf-eyebrow">Where it came from</span>
        <p className="explorer-origin__text">
          Seed data{typeof p.generator === "string" ? `: ${p.generator}` : ""}
          {typeof p.as_of === "string" ? `, as of ${p.as_of}` : ""}. No chat wrote it.
        </p>
        {datasets.length ? (
          <ul className="explorer-origin__list">
            {datasets.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  }
  return null;
}

// The selected node or relationship ------------------------------------------------------------

/** The projects and roles behind one of a builder's skills. */
function Evidence({ builder, skill, from }: { builder: string; skill: string; from: From }) {
  const profile = useApi<Profile>(
    `/api/builders/${encodeURIComponent(builder)}${from ? "?from=replay" : ""}`,
  );
  if (profile.state !== "ready") return null;
  const items = [...profile.data.projects, ...profile.data.roles].filter((i) =>
    i.skills.includes(skill),
  );
  return (
    <div>
      <dt className="pf-eyebrow">Evidence</dt>
      <dd>
        {items.length
          ? items.map((i) => `${i.title}, ${span(i.from, i.to) ?? ""}`).join("; ")
          : "None dated: the level is as stated."}
      </dd>
    </div>
  );
}

function EdgeDetail(props: { edge: GraphEdge; view: Neighbourhood; from: From }) {
  const { edge, view } = props;
  const name = (id: string) => {
    const node = view.nodes.find((n) => n.id === id);
    return node ? nameOf(node) : id;
  };
  const src = typeof edge.props.src === "string" ? edge.props.src : null;
  const builder = edge.type === "HAS_SKILL" && edge.from.startsWith("Builder:");
  return (
    <>
      <span className="pf-eyebrow">Selected fact</span>
      <h2 className="explorer-detail__title">
        {name(edge.from)} <code className="explorer-detail__type">{edge.type}</code> {name(edge.to)}
      </h2>
      <Facts props={edge.props} />
      {builder || src ? (
        <dl className="explorer-facts">
          {builder ? (
            <Evidence
              builder={edge.from.slice("Builder:".length)}
              skill={name(edge.to)}
              from={props.from}
            />
          ) : null}
          {src ? (
            <div className="explorer-facts__wide">
              <dt className="pf-eyebrow">Source</dt>
              <dd>
                <code className="pf-id">{src}</code>
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {src ? <Origin key={src} src={src} from={props.from} /> : null}
    </>
  );
}

function NodeDetail(props: {
  node: GraphNode;
  view: Neighbourhood;
  from: From;
  onOpen: (id: string) => void;
}) {
  const { node } = props;
  const src = typeof node.props.src === "string" ? node.props.src : null;
  const text = typeof node.props.text === "string" ? node.props.text : null;
  return (
    <>
      <span className="pf-eyebrow">
        {node.id === props.view.center ? "Centre" : "Selected"} · {node.label}
        {fromChat(node.props) ? " · from chat" : ""}
      </span>
      <h2 className="explorer-detail__title">{nameOf(node)}</h2>
      {text ? <blockquote className="results-quote">"{text}"</blockquote> : null}
      <Facts props={node.props} />
      <dl className="explorer-facts">
        <div className="explorer-facts__wide">
          <dt className="pf-eyebrow">Node</dt>
          <dd>
            <code className="pf-id">{node.id}</code>
          </dd>
        </div>
        {src ? (
          <div className="explorer-facts__wide">
            <dt className="pf-eyebrow">Source</dt>
            <dd>
              <code className="pf-id">{src}</code>
            </dd>
          </div>
        ) : null}
      </dl>
      {node.id !== props.view.center ? (
        <button
          type="button"
          className="pf-btn pf-btn--quiet explorer-detail__open"
          onClick={() => props.onOpen(node.id)}
        >
          Centre the explorer on {nameOf(node)}
        </button>
      ) : null}
      {src ? <Origin key={src} src={src} from={props.from} /> : null}
    </>
  );
}

export function Selected(props: {
  view: Neighbourhood;
  selected: string;
  from: From;
  onOpen: (id: string) => void;
}) {
  const edge = props.view.edges.find((e) => e.id === props.selected);
  const node = props.view.nodes.find((n) => n.id === props.selected);
  return (
    <section className="explorer-detail" aria-label="Selected">
      {edge ? (
        <EdgeDetail edge={edge} view={props.view} from={props.from} />
      ) : node ? (
        <NodeDetail node={node} view={props.view} from={props.from} onOpen={props.onOpen} />
      ) : (
        <p className="explorer-detail__none">Pick a node or a line to see its facts.</p>
      )}
    </section>
  );
}

// The lane's context ------------------------------------------------------------------------------

const CONTEXT_NOTE: Record<LaneId, string> = {
  builder:
    "Before every turn, the builder lane reads the profile as the graph holds it, with the source of every fact.",
  hiring:
    "Before every turn, the hiring lane reads the company, its jobs, and the brief and last search this session saved.",
  find_work:
    "Before every turn, the find-work lane reads the profile and the applications already sent.",
};

/** Which lane context the view is about: the session in view, or the centre's own lane. */
export function contextQuery(view: Neighbourhood, from: From): string | null {
  const center = view.nodes.find((n) => n.id === view.center);
  const inView = view.nodes.find(
    (n) =>
      (n.label === "Entry" || n.label === "ToolExecution") && typeof n.props.session === "string",
  );
  const session =
    center?.label === "Brief" || center?.label === "Session"
      ? center.key
      : typeof inView?.props.session === "string"
        ? inView.props.session
        : null;
  const tail = fromParam(from);
  if (session) return `/api/context?session=${encodeURIComponent(session)}${tail}`;
  if (center?.label === "Builder") {
    return `/api/context?lane=builder&subject=${encodeURIComponent(center.key)}${tail}`;
  }
  if (center?.label === "Company") {
    return `/api/context?lane=hiring&subject=${encodeURIComponent(center.key)}${tail}`;
  }
  return null;
}

function ContextQuery(props: {
  name: string;
  rows: number;
  ms: number;
  title: string;
  note: string | undefined;
  param: string | null;
  open: boolean;
}) {
  const text = useApi<QueryText>(`/api/queries/${encodeURIComponent(props.name)}`);
  if (text.state !== "ready") return null;
  const params =
    props.param && text.data.params.length === 1
      ? `$${text.data.params[0]} = "${props.param}"`
      : undefined;
  return (
    <QueryFold
      name={props.name}
      cypher={text.data.cypher}
      rows={props.rows}
      ms={props.ms}
      title={props.title}
      open={props.open}
      {...(props.note ? { note: props.note } : {})}
      {...(params ? { params } : {})}
    />
  );
}

export function LaneContext({ path }: { path: string }) {
  const context = useApi<ContextView>(path);
  if (context.state === "loading") return null;
  if (context.state === "error") {
    // A server without chat has no lanes to ask; the explorer still works without this panel.
    return context.error.code === "no_chat" ? null : (
      <Notice kind="error" code={context.error.code} />
    );
  }
  const view = context.data;
  const lane = laneOf(view.lane);
  const seen = new Set<string>();
  const queries = view.queries.filter((q) => !seen.has(q.name) && seen.add(q.name));
  return (
    <section className="explorer-context" aria-label="The lane's context">
      {queries.map((q, i) => (
        <ContextQuery
          key={q.name}
          name={q.name}
          rows={q.rows}
          ms={q.ms}
          title={
            i === 0
              ? `The Cypher behind the ${LANE_INFO[lane].name.toLowerCase()} lane's context`
              : "And then"
          }
          note={i === 0 ? CONTEXT_NOTE[lane] : undefined}
          param={q.name === "brief" ? view.session : view.subject}
          open={i === 0}
        />
      ))}
      <details className="explorer-context__facts">
        <summary>What the model reads now</summary>
        <pre>{view.facts || "Nothing yet."}</pre>
      </details>
    </section>
  );
}
