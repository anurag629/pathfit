// The explorer's graph in the map's own language (D-047): builders are origin dots, skills are
// stations, jobs are termini, projects and roles are evidence, the agent's session runs on its own
// line and a source is dashed. This file is pure, so the route layout and labels are tested
// without a canvas.
import type { GraphEdge, GraphNode, Neighbourhood } from "@pathfit/contracts";

export type Kind = "builder" | "skill" | "job" | "evidence" | "place" | "session" | "source";

const KIND: Record<string, Kind> = {
  Builder: "builder",
  Skill: "skill",
  Job: "job",
  Project: "evidence",
  Role: "evidence",
  Credential: "evidence",
  Brief: "evidence",
  SearchRun: "evidence",
  Application: "evidence",
  Session: "session",
  Entry: "session",
  ToolCall: "session",
  ToolExecution: "session",
  Confirmation: "session",
  Source: "source",
};

export function kindOf(label: string): Kind {
  return KIND[label] ?? "place";
}

export type Layer = "domain" | "provenance" | "session";
export const LAYER_ORDER: Layer[] = ["domain", "provenance", "session"];
export const LAYER_NAMES: Record<Layer, string> = {
  domain: "Domain",
  provenance: "Provenance",
  session: "Agent session",
};

/** "domain,session" to layers, in the toggle's order; anything unknown is dropped. */
export function parseLayers(value: string | null): Layer[] {
  if (value === null) return [...LAYER_ORDER];
  const asked = new Set(value.split(","));
  return LAYER_ORDER.filter((l) => asked.has(l));
}

const str = (v: unknown): string | null =>
  typeof v === "string" && v ? v : typeof v === "number" ? String(v) : null;

export const fromChat = (props: Record<string, unknown>): boolean =>
  String(props.src ?? "").startsWith("exec:");

/** "2025-03 to now". */
export function span(from: unknown, to: unknown): string | null {
  const f = str(from);
  return f ? `${f} to ${str(to) ?? "now"}` : null;
}

const SESSION_NAMES: Record<string, string> = {
  Session: "Session",
  ToolCall: "Tool call",
  ToolExecution: "Execution",
  Confirmation: "Confirmation",
};

/** Nodes chat writes with no name or title of their own. */
const UNNAMED: Record<string, string> = {
  Brief: "Brief",
  SearchRun: "Search run",
  Application: "Application",
};

/** A node's name as the explorer writes it. */
export function nameOf(node: GraphNode): string {
  const p = node.props;
  if (node.label === "Entry") {
    return p.kind === "user" ? `User turn ${str(p.turn) ?? ""}`.trim() : "Assistant";
  }
  if (node.label === "Source") return `Source ${node.key}`;
  return (
    SESSION_NAMES[node.label] ?? str(p.name) ?? str(p.title) ?? UNNAMED[node.label] ?? node.key
  );
}

function edgeBetween(edges: GraphEdge[], type: string, from: string, to: string) {
  return edges.find((e) => e.type === type && e.from === from && e.to === to);
}

/** The small line under a node's name: what it is, and how the centre holds it. */
export function captionOf(node: GraphNode, view: Neighbourhood): string {
  const p = node.props;
  const chat = fromChat(p) ? " · from chat" : "";
  switch (node.label) {
    case "Builder": {
      const years = typeof p.years === "number" ? ` · ${p.years} y` : "";
      return `builder${years}`;
    }
    case "Skill": {
      const held = edgeBetween(view.edges, "HAS_SKILL", view.center, node.id);
      if (held) {
        const hp = held.props;
        return [`level ${str(hp.level) ?? "?"}`, `${str(hp.years) ?? "?"} y`]
          .concat(fromChat(hp) ? ["from chat"] : [])
          .join(" · ");
      }
      const need = edgeBetween(view.edges, "REQUIRES", view.center, node.id);
      if (need) {
        return need.props.must_have
          ? `must-have · level ${str(need.props.min_level) ?? "?"}`
          : "nice to have";
      }
      return "skill";
    }
    case "Job": {
      const by = view.edges.find((e) => e.type === "POSTED" && e.to === node.id);
      const company = by ? view.nodes.find((n) => n.id === by.from) : undefined;
      return company ? `job · ${nameOf(company)}` : "job";
    }
    case "Project":
      return `project · ${fromChat(p) ? "from chat" : (span(p.from, p.to) ?? "")}`;
    case "Role":
      return `role · ${span(p.from, p.to) ?? ""}${chat}`;
    case "Entry":
      return p.kind === "user" ? "user" : (str(p.model) ?? "model");
    case "ToolCall":
      return str(p.name) ?? "";
    case "ToolExecution":
      return str(p.status) ?? "";
    case "Confirmation":
      return str(p.state) ?? "";
    case "Session":
      return str(p.lane) ?? "";
    case "Source":
      return str(p.as_of) ? `seed · ${p.as_of}` : "seed";
    default:
      return `${node.label.toLowerCase()}${chat}`;
  }
}

/** The line an edge is drawn as. */
export type EdgeLine =
  | "held"
  | "chat"
  | "implies"
  | "near"
  | "session"
  | "source"
  | "seed"
  | "plain";

export function lineOf(edge: GraphEdge): EdgeLine {
  switch (edge.type) {
    case "HAS_SKILL":
    case "USES":
    case "USED":
    case "REQUIRES":
      return fromChat(edge.props) ? "chat" : "held";
    case "IMPLIES":
      return "implies";
    case "RELATED_TO":
      return "near";
    case "NEXT":
    case "CALLED":
    case "EXECUTED_AS":
    case "AWAITS":
    case "HEAD":
      return "session";
    case "SOURCE":
      return edge.to.startsWith("Source:") ? "seed" : "source";
    default:
      return fromChat(edge.props) ? "chat" : "plain";
  }
}

// The route layout ------------------------------------------------------------------------------

export interface Placed {
  x: number;
  y: number;
  /** Where the name sits: beside a column's node, or under it. */
  text: "left" | "right" | "below";
}

const ROW = 52;
/** A column with more nodes than this splits into two, side by side, so the map stays readable. */
const PER_COLUMN = 8;
const SUB = 190;
const COL = { left: -260, right: 240 };
const SESSION_STEP = 150;

type Slot = "center" | "left" | "right" | "far" | "bottom" | "top";

function slotOf(node: GraphNode, center: string): Slot {
  if (node.id === center) return "center";
  const kind = kindOf(node.label);
  if (kind === "session") return "top";
  if (node.label === "Skill" || node.label === "Category") return "right";
  if (node.label === "Job") return "far";
  if (kind === "evidence" || kind === "builder") return "left";
  return "bottom";
}

/** The order within a column: chat-written facts first, then the strongest, then by name. */
function columnOrder(view: Neighbourhood) {
  const held = (id: string) =>
    view.edges.find((e) => e.from === view.center && e.to === id && e.type === "HAS_SKILL");
  return (a: GraphNode, b: GraphNode) => {
    const ea = held(a.id);
    const eb = held(b.id);
    const chat = (n: GraphNode, e: GraphEdge | undefined) =>
      fromChat(n.props) || (e ? fromChat(e.props) : false) ? 0 : 1;
    const level = (e: GraphEdge | undefined) => -Number(e?.props.level ?? 0);
    return (
      chat(a, ea) - chat(b, eb) ||
      level(ea) - level(eb) ||
      String(b.props.from ?? "").localeCompare(String(a.props.from ?? "")) ||
      nameOf(a).localeCompare(nameOf(b))
    );
  };
}

/**
 * The session nodes as rows, one per tool execution: the user's entry, the assistant's, the call,
 * the execution and its confirmation, in the order the turn ran. Anything left over gets a row.
 */
export function sessionRows(nodes: GraphNode[], edges: GraphEdge[]): GraphNode[][] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const into = (type: string, to: string) => edges.find((e) => e.type === type && e.to === to);
  const out = (type: string, from: string) => edges.find((e) => e.type === type && e.from === from);
  const placed = new Set<string>();
  const rows: GraphNode[][] = [];
  const executions = nodes.filter((n) => n.label === "ToolExecution");
  for (const x of executions) {
    const chain: GraphNode[] = [];
    const call = into("EXECUTED_AS", x.id);
    const entry = call ? into("CALLED", call.from) : undefined;
    const entries: string[] = [];
    let at = entry?.from;
    while (at) {
      entries.unshift(at);
      at = into("NEXT", at)?.from;
    }
    const confirmation = out("AWAITS", x.id)?.to;
    for (const id of [...entries, call?.from, x.id, confirmation]) {
      const node = id ? byId.get(id) : undefined;
      if (node && !placed.has(node.id)) {
        chain.push(node);
        placed.add(node.id);
      }
    }
    if (chain.length) rows.push(chain);
  }
  const rest = nodes.filter((n) => kindOf(n.label) === "session" && !placed.has(n.id));
  if (rest.length) rows.push(rest);
  return rows;
}

/**
 * Fixed positions for the route layout: the centre in the middle, evidence to its left, the skills
 * it holds to its right as stations, jobs further right as termini, places and sources in a row
 * underneath, and the agent's turns in rows above.
 */
export function routeLayout(view: Neighbourhood): Map<string, Placed> {
  const at = new Map<string, Placed>();
  const columns: Record<"left" | "right" | "far" | "bottom", GraphNode[]> = {
    left: [],
    right: [],
    far: [],
    bottom: [],
  };
  const session: GraphNode[] = [];
  for (const node of view.nodes) {
    const slot = slotOf(node, view.center);
    if (slot === "center") at.set(node.id, { x: 0, y: 0, text: "below" });
    else if (slot === "top") session.push(node);
    else columns[slot].push(node);
  }
  const order = columnOrder(view);
  let tallest = 0;
  /** Lays a column out from `x`, stepping `dir` for each extra sub-column; returns its far edge. */
  const column = (list: GraphNode[], x: number, dir: 1 | -1, text: Placed["text"]): number => {
    const subs = Math.max(1, Math.ceil(list.length / PER_COLUMN));
    const per = Math.ceil(list.length / subs);
    tallest = Math.max(tallest, per * ROW);
    list.forEach((node, i) => {
      const sub = Math.floor(i / per);
      const row = i % per;
      const inSub = Math.min(per, list.length - sub * per);
      at.set(node.id, {
        x: x + dir * sub * SUB,
        y: (-(inSub - 1) * ROW) / 2 + row * ROW,
        text,
      });
    });
    return x + dir * (subs - 1) * SUB;
  };
  column(columns.left.sort(order), COL.left, -1, "left");
  const rightEdge = column(columns.right.sort(order), COL.right, 1, "right");
  column(columns.far.sort(order), rightEdge + (columns.right.length ? 260 : 0), 1, "right");
  const bottom = columns.bottom.sort(
    (a, b) =>
      Number(kindOf(a.label) === "source") - Number(kindOf(b.label) === "source") ||
      nameOf(a).localeCompare(nameOf(b)),
  );
  const below = Math.max(tallest / 2, ROW) + 70;
  const width = (bottom.length - 1) * 140;
  bottom.forEach((node, i) => {
    at.set(node.id, { x: -width / 2 + i * 140, y: below, text: "below" });
  });
  const rows = sessionRows(session, view.edges);
  const above = -Math.max(tallest / 2, ROW) - 90;
  rows.forEach((row, r) => {
    row.forEach((node, i) => {
      at.set(node.id, {
        x: COL.left + i * SESSION_STEP,
        y: above - (rows.length - 1 - r) * 90,
        text: "below",
      });
    });
  });
  return at;
}

/** "16 nodes · 1 hop", plus what else the layers brought. */
export function summaryOf(view: Neighbourhood): string {
  const turns = view.nodes.filter((n) => n.label === "Entry" && n.props.kind === "user").length;
  const parts = [`${view.nodes.length} nodes · 1 hop`];
  if (view.truncated) parts.push("more neighbours than shown");
  if (turns) {
    parts.push(
      `plus the ${turns === 1 ? "chat turn" : `${turns} chat turns`} behind its chat facts`,
    );
  }
  return parts.join(", ");
}

/** The element the aside opens on: the newest chat-written fact about the centre, or the centre. */
export function defaultSelection(view: Neighbourhood): string {
  const chat = view.edges.find(
    (e) =>
      (e.from === view.center || e.to === view.center) &&
      e.type === "HAS_SKILL" &&
      fromChat(e.props),
  );
  return chat?.id ?? view.center;
}

/** Lower case with accents removed, as the server's name lookup compares names. */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}
