// P08.T07: the graph explorer. A node's neighbourhood in three layers (the domain graph, the
// source behind each fact, and the agent turns that wrote them), drawn as routes or freely, with
// the selected fact and the lane's context beside it. Everything lives in the URL:
//
//   ?node=Label:key   the centre (default: Inês)        ?find=name  look a node up by name
//   ?layers=a,b       which layers (default all three)  ?layout=free
//   ?sel=id           the selected node or line         ?from=replay  read the recorded store
import type { Neighbourhood, NodeHit } from "@pathfit/contracts";
import { lazy, Suspense, useEffect, useState } from "react";
import { useApi } from "../api.ts";
import { ExplorerLegend, LayerToggle } from "../ds/layers.tsx";
import { Notice } from "../ds/notice.tsx";
import { contextQuery, type From, LaneContext, Selected } from "../explorer/details.tsx";
import {
  defaultSelection,
  fold,
  LAYER_NAMES,
  LAYER_ORDER,
  type Layer,
  nameOf,
  parseLayers,
  summaryOf,
} from "../explorer/graph.ts";
import { Link, navigate, useLocation } from "../router.tsx";

const GraphCanvas = lazy(() => import("../explorer/canvas.tsx"));

/** Inês, the builder the story follows (D-034). */
export const HERO_NODE = "Builder:h-ines";

/** The current URL with some parameters changed (null removes one). */
function withParams(changes: Record<string, string | null>): string {
  const params = new URLSearchParams(window.location.search);
  for (const [k, v] of Object.entries(changes)) {
    if (v === null) params.delete(k);
    else params.set(k, v);
  }
  const query = params.toString();
  return `/explorer${query ? `?${query}` : ""}`;
}

export function explorerHref(node: string, from: From = null): string {
  return `/explorer?node=${encodeURIComponent(node)}${from ? "&from=replay" : ""}`;
}

/** The hit a name lookup can open straight away: the only exact match, or the only match. */
export function pickHit(find: string, hits: NodeHit[]): NodeHit | undefined {
  const want = fold(find);
  const exact = hits.filter((h) => fold(h.name) === want || (h.alias && fold(h.alias) === want));
  if (exact.length === 1) return exact[0];
  if (exact.length === 0 && hits.length === 1) return hits[0];
  return undefined;
}

function Lookup({ find, from }: { find: string; from: From }) {
  const hits = useApi<{ nodes: NodeHit[] }>(
    `/api/nodes?q=${encodeURIComponent(find)}${from ? "&from=replay" : ""}`,
  );
  const pick = hits.state === "ready" ? pickHit(find, hits.data.nodes) : undefined;
  useEffect(() => {
    if (pick) navigate(withParams({ node: pick.id, find: null, sel: null }), { replace: true });
  }, [pick]);
  if (hits.state === "loading" || pick) {
    return <Notice kind="loading" title={`Looking for ${find}`} />;
  }
  if (hits.state === "error") return <Notice kind="error" code={hits.error.code} />;
  if (hits.data.nodes.length === 0) {
    return (
      <Notice kind="empty" title={`Nothing in the graph is called "${find}"`}>
        <p className="pf-notice__hint">
          Try a builder, skill, job, company or city.{" "}
          <Link to={explorerHref(HERO_NODE, from)}>Open Inês Duarte</Link>
        </p>
      </Notice>
    );
  }
  return (
    <section className="explorer-choices" aria-label="Matches">
      <span className="pf-eyebrow">
        {hits.data.nodes.length} nodes match "{find}". Pick one.
      </span>
      <ul className="explorer-choices__list">
        {hits.data.nodes.map((h) => (
          <li key={h.id}>
            <Link to={withParams({ node: h.id, find: null, sel: null })}>
              <strong>{h.name}</strong>
              <span className="explorer-choices__meta">
                {h.label.toLowerCase()}
                {h.alias ? ` · as "${h.alias}"` : ""}
                {h.detail ? ` · ${h.detail}` : ""}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Every node and line as a list, for keyboards and screen readers (the canvas is a picture). */
function ElementList(props: {
  view: Neighbourhood;
  selected: string;
  onSelect: (id: string) => void;
}) {
  const name = (id: string) => {
    const node = props.view.nodes.find((n) => n.id === id);
    return node ? nameOf(node) : id;
  };
  return (
    <details className="explorer-list">
      <summary>Every node and relationship as a list</summary>
      <div className="explorer-list__cols">
        <ul aria-label="Nodes">
          {props.view.nodes.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                className="pf-link"
                aria-pressed={n.id === props.selected}
                onClick={() => props.onSelect(n.id)}
              >
                {nameOf(n)}
              </button>{" "}
              <span className="explorer-list__meta">{n.label}</span>
            </li>
          ))}
        </ul>
        <ul aria-label="Relationships">
          {props.view.edges.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                className="pf-link"
                aria-pressed={e.id === props.selected}
                onClick={() => props.onSelect(e.id)}
              >
                {name(e.from)} {e.type} {name(e.to)}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

function NodeSearch({ current }: { current: string }) {
  const [text, setText] = useState(current);
  useEffect(() => setText(current), [current]);
  return (
    <form
      className="explorer-find"
      aria-label="Find a node"
      onSubmit={(e) => {
        e.preventDefault();
        const q = text.trim();
        if (q) navigate(withParams({ find: q, node: null, sel: null }));
      }}
    >
      <label className="explorer-find__label">
        <span className="pf-field__label">Node</span>
        <input
          className="pf-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Builder, skill, job or city"
          aria-label="Builder, skill, job or city"
        />
      </label>
    </form>
  );
}

export function Explorer() {
  const { query } = useLocation();
  const from: From = query.get("from") === "replay" ? "replay" : null;
  const find = query.get("find");
  const node = query.get("node") ?? (find ? null : HERO_NODE);
  const layers = parseLayers(query.get("layers"));
  const layout = query.get("layout") === "free" ? "free" : "route";
  const graph = useApi<Neighbourhood>(
    node
      ? `/api/graph?node=${encodeURIComponent(node)}&layers=${layers.join(",")}&limit=60${from ? "&from=replay" : ""}`
      : null,
  );
  const view = graph.state === "ready" ? graph.data : null;
  const selected = view ? (query.get("sel") ?? defaultSelection(view)) : null;
  const center = view?.nodes.find((n) => n.id === view.center);
  const select = (id: string) => navigate(withParams({ sel: id }), { replace: true });
  const open = (id: string) => navigate(withParams({ node: id, sel: null, find: null }));
  const toggle = (layer: Layer) => {
    const next = layers.includes(layer) ? layers.filter((l) => l !== layer) : [...layers, layer];
    const ordered = LAYER_ORDER.filter((l) => next.includes(l));
    navigate(withParams({ layers: ordered.length === 3 ? null : ordered.join(","), sel: null }), {
      replace: true,
    });
  };
  const context = view ? contextQuery(view, from) : null;

  return (
    <>
      <section aria-label="Explorer controls" className="chat-bar explorer-bar">
        <NodeSearch current={center ? nameOf(center) : (find ?? "")} />
        <LayerToggle
          layers={LAYER_ORDER.map((id) => ({
            id,
            label: LAYER_NAMES[id],
            on: layers.includes(id),
          }))}
          onToggle={toggle}
        />
        {/* biome-ignore lint/a11y/useSemanticElements: a toggle pair of pressed buttons, not a form fieldset. */}
        <div className="segmented" role="group" aria-label="Layout">
          {(["route", "free"] as const).map((l) => (
            <button
              key={l}
              type="button"
              className="segmented__item explorer-bar__layout"
              aria-pressed={layout === l}
              onClick={() =>
                navigate(withParams({ layout: l === "free" ? "free" : null }), { replace: true })
              }
            >
              {l === "route" ? "Route layout" : "Free layout"}
            </button>
          ))}
        </div>
        {view ? <span className="chat-bar__note">{summaryOf(view)}</span> : null}
      </section>
      {from ? (
        <p className="explorer-strip">
          Reading the recorded session's store, as the replay does.{" "}
          <Link to={withParams({ from: null, sel: null })}>Read the live graph instead</Link>
        </p>
      ) : null}
      <main className="explorer">
        {find && !query.get("node") ? (
          <div className="explorer-main">
            <Lookup find={find} from={from} />
          </div>
        ) : graph.state === "loading" ? (
          <div className="explorer-main">
            <Notice kind="loading" title="Reading the graph" />
          </div>
        ) : graph.state === "error" ? (
          <div className="explorer-main">
            {graph.error.code === "not_found" || graph.error.code === "bad_node" ? (
              <Notice
                kind="empty"
                title="Pick a node to explore"
                action={<Link to={explorerHref(HERO_NODE, from)}>Open Inês Duarte</Link>}
                detail={graph.error.message}
              >
                <p className="pf-notice__hint">
                  Search for a builder, skill or job above, or open one from a route. The explorer
                  starts from there.
                </p>
              </Notice>
            ) : (
              <Notice
                kind="error"
                code={graph.error.code}
                detail={graph.error.message}
                action={<Link to={explorerHref(HERO_NODE, from)}>Open Inês Duarte</Link>}
              />
            )}
          </div>
        ) : view && selected ? (
          <>
            <section
              className="explorer-main"
              aria-label={`Graph around ${center ? nameOf(center) : view.center}`}
            >
              <Suspense fallback={<Notice kind="loading" title="Drawing the graph" />}>
                <GraphCanvas
                  view={view}
                  layout={layout}
                  selected={selected}
                  onSelect={select}
                  onOpen={open}
                  label={`${summaryOf(view)}. The list below has every node and relationship.`}
                />
              </Suspense>
              <ExplorerLegend />
              <p className="explorer-hint">
                Click a node or a line to see its facts and where they came from. Double-click a
                node to centre on it.
              </p>
              <ElementList view={view} selected={selected} onSelect={select} />
            </section>
            <aside className="explorer-aside" aria-label="Selected fact">
              <Selected key={selected} view={view} selected={selected} from={from} onOpen={open} />
              {context ? <LaneContext key={context} path={context} /> : null}
            </aside>
          </>
        ) : null}
      </main>
    </>
  );
}
