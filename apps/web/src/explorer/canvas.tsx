// P08.T07: the explorer's canvas, cytoscape.js drawing a neighbourhood in the map's language. The
// colours come from the design tokens on the page, read again when the theme changes, so both
// themes draw from one source. Loaded lazily: only the explorer pays for cytoscape.
import type { Neighbourhood } from "@pathfit/contracts";
import cytoscape, { type Core, type ElementDefinition, type StylesheetJson } from "cytoscape";
import { useEffect, useRef } from "react";
import { captionOf, fromChat, kindOf, lineOf, nameOf, routeLayout } from "./graph.ts";

export interface GraphCanvasProps {
  view: Neighbourhood;
  layout: "route" | "free";
  selected: string | null;
  onSelect: (id: string) => void;
  onOpen: (node: string) => void;
  label: string;
}

/** Above this many nodes, labels drop their second line. */
const BUSY = 30;

function elementsOf(view: Neighbourhood, layout: "route" | "free"): ElementDefinition[] {
  const placed = routeLayout(view);
  const busy = view.nodes.length > BUSY;
  const nodes: ElementDefinition[] = view.nodes.map((node) => {
    const at = placed.get(node.id) ?? { x: 0, y: 0, text: "below" as const };
    const classes = [
      kindOf(node.label),
      node.label.toLowerCase(),
      node.id === view.center ? "center" : "",
      fromChat(node.props) ? "chat" : "",
      `text-${layout === "route" ? at.text : "below"}`,
    ];
    const held = view.edges.find(
      (e) => e.type === "HAS_SKILL" && e.from === view.center && e.to === node.id,
    );
    if (held && fromChat(held.props)) classes.push("chat");
    return {
      group: "nodes",
      data: {
        id: node.id,
        // A busy view keeps names only; the panel has the rest.
        label:
          busy && node.id !== view.center
            ? nameOf(node)
            : `${nameOf(node)}\n${captionOf(node, view)}`,
      },
      position: { x: at.x, y: at.y },
      classes: classes.filter(Boolean).join(" "),
    };
  });
  const edges: ElementDefinition[] = view.edges.map((edge) => ({
    group: "edges",
    data: { id: edge.id, source: edge.from, target: edge.to, type: edge.type },
    classes: lineOf(edge),
  }));
  return [...nodes, ...edges];
}

function styleOf(el: HTMLElement): StylesheetJson {
  const css = getComputedStyle(el);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const c = {
    ink: v("--ink"),
    muted: v("--ink-muted"),
    surface: v("--surface"),
    sunken: v("--surface-sunken"),
    control: v("--control-line"),
    direct: v("--line-direct"),
    implies: v("--line-implies"),
    near: v("--line-near"),
    session: v("--line-session"),
    focus: v("--focus"),
    body: v("--font-body"),
    display: v("--font-display"),
    mono: v("--font-mono"),
  };
  return [
    {
      selector: "node",
      style: {
        width: 14,
        height: 14,
        "background-color": c.sunken,
        "border-width": 2,
        "border-color": c.control,
        label: "data(label)",
        "font-family": c.body,
        "font-size": 12.5,
        color: c.ink,
        "text-wrap": "wrap",
        "text-max-width": "170px",
        "line-height": 1.3,
        "text-valign": "bottom",
        "text-halign": "center",
        "text-margin-y": 4,
        "text-background-color": c.surface,
        "text-background-opacity": 0.85,
        "text-background-padding": "1px",
        // Labels too small to read are left out until the map is zoomed in.
        "min-zoomed-font-size": 8,
      },
    },
    { selector: "node.builder", style: { "background-color": c.ink, "border-width": 0 } },
    {
      selector: "node.skill",
      style: { "background-color": c.surface, "border-color": c.direct, "border-width": 3 },
    },
    { selector: "node.skill.chat", style: { "background-color": c.direct } },
    {
      selector: "node.job",
      style: {
        shape: "rectangle",
        "background-color": c.ink,
        "border-width": 0,
        width: 16,
        height: 16,
      },
    },
    {
      selector: "node.evidence",
      style: { shape: "round-rectangle", "border-color": c.muted, width: 16, height: 16 },
    },
    {
      selector: "node.evidence.chat",
      style: { "border-style": "dashed", "border-color": c.session },
    },
    { selector: "node.session", style: { "background-color": c.session, "border-width": 0 } },
    {
      selector: "node.toolcall",
      style: { "background-color": c.surface, "border-color": c.session, "border-width": 3 },
    },
    {
      selector: "node.toolexecution",
      style: { "outline-width": 2, "outline-color": c.session, "outline-offset": 3 },
    },
    {
      selector: "node.source",
      style: { "background-color": c.surface, "border-style": "dashed", "border-color": c.ink },
    },
    {
      selector: "node.center",
      style: {
        width: 24,
        height: 24,
        "font-family": c.display,
        "font-size": 15,
        "font-weight": 700,
      },
    },
    {
      selector: "node.text-left",
      style: {
        "text-halign": "left",
        "text-valign": "center",
        "text-margin-x": -9,
        "text-margin-y": 0,
      },
    },
    {
      selector: "node.text-right",
      style: {
        "text-halign": "right",
        "text-valign": "center",
        "text-margin-x": 9,
        "text-margin-y": 0,
      },
    },
    {
      selector: "edge",
      style: { width: 2, "line-color": c.control, "curve-style": "bezier", opacity: 0.95 },
    },
    { selector: "edge.held", style: { "line-color": c.direct, width: 2.5 } },
    { selector: "edge.chat", style: { "line-color": c.direct, width: 4.5 } },
    { selector: "edge.implies", style: { "line-color": c.implies, width: 3 } },
    {
      selector: "edge.near",
      style: {
        "line-color": c.near,
        width: 2.5,
        "line-style": "dashed",
        "line-dash-pattern": [8, 6],
      },
    },
    { selector: "edge.session", style: { "line-color": c.session, width: 4 } },
    {
      selector: "edge.source",
      style: {
        "line-color": c.session,
        width: 2,
        "line-style": "dashed",
        "line-dash-pattern": [2, 5],
        "line-cap": "round",
      },
    },
    {
      selector: "edge.seed",
      style: {
        "line-color": c.ink,
        width: 1.5,
        "line-style": "dashed",
        "line-dash-pattern": [5, 4],
      },
    },
    {
      selector: ".sel",
      style: {
        "underlay-color": c.focus,
        "underlay-opacity": 0.28,
        "underlay-padding": 6,
        "z-index": 10,
      },
    },
    {
      selector: "edge.sel",
      style: {
        label: "data(type)",
        "font-family": c.mono,
        "font-size": 11,
        color: c.ink,
        "text-background-color": c.surface,
        "text-background-opacity": 0.9,
        "text-background-padding": "2px",
        "text-rotation": "autorotate",
      },
    },
  ] as StylesheetJson;
}

function runLayout(cy: Core, layout: "route" | "free") {
  // The free layout starts from the route positions, so it settles the same way every time.
  cy.layout({ name: "preset", fit: true, padding: 40 }).run();
  if (layout === "free") {
    cy.layout({
      name: "cose",
      animate: false,
      randomize: false,
      fit: true,
      padding: 40,
      nodeRepulsion: () => 400_000,
      idealEdgeLength: () => 120,
      nodeOverlap: 20,
      gravity: 0.2,
    }).run();
  }
}

export default function GraphCanvas(props: GraphCanvasProps) {
  const box = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const handlers = useRef(props);
  handlers.current = props;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const cy = cytoscape({
      container: el,
      style: styleOf(el),
      minZoom: 0.2,
      maxZoom: 2.5,
      // The page scrolls with the wheel; zoom is on the buttons, panning by dragging.
      userZoomingEnabled: false,
      boxSelectionEnabled: false,
      autoungrabify: false,
    });
    cyRef.current = cy;
    cy.on("tap", "node, edge", (e) => handlers.current.onSelect(e.target.id()));
    cy.on("dbltap", "node", (e) => handlers.current.onOpen(e.target.id()));
    cy.on("mouseover", "node, edge", () => {
      el.style.cursor = "pointer";
    });
    cy.on("mouseout", "node, edge", () => {
      el.style.cursor = "";
    });
    const restyle = () => cy.style(styleOf(el));
    const watch = new MutationObserver(restyle);
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    // Labels are measured with the font on hand; measure again once the web fonts load.
    document.fonts?.ready.then(() => {
      if (!cy.destroyed()) cy.style().update();
    });
    const resize = new ResizeObserver(() => cy.resize());
    resize.observe(el);
    return () => {
      watch.disconnect();
      resize.disconnect();
      cy.destroy();
      cyRef.current = null;
    };
  }, []);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.elements().remove();
      cy.add(elementsOf(props.view, props.layout));
    });
    runLayout(cy, props.layout);
  }, [props.view, props.layout]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the elements are rebuilt when the view or layout changes, so the mark goes on again.
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.elements(".sel").removeClass("sel");
    if (props.selected) cy.getElementById(props.selected).addClass("sel");
  }, [props.selected, props.view, props.layout]);

  const zoom = (factor: number) => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.zoom({
      level: cy.zoom() * factor,
      renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
    });
  };

  return (
    <div className="explorer-canvas">
      <div ref={box} className="explorer-canvas__cy" role="img" aria-label={props.label} />
      {/* biome-ignore lint/a11y/useSemanticElements: a toolbar of buttons, not a form fieldset. */}
      <div className="explorer-canvas__zoom" role="group" aria-label="Zoom">
        <button type="button" className="pf-btn pf-btn--quiet" onClick={() => zoom(1.25)}>
          Zoom in
        </button>
        <button type="button" className="pf-btn pf-btn--quiet" onClick={() => zoom(0.8)}>
          Zoom out
        </button>
        <button
          type="button"
          className="pf-btn pf-btn--quiet"
          onClick={() => cyRef.current?.fit(undefined, 40)}
        >
          Fit
        </button>
      </div>
    </div>
  );
}
