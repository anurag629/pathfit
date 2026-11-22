// P06: the HTTP API's shapes, shared by apps/server and the P08 UI. Request bodies are zod
// schemas, so the server validates exactly what the UI is typed against. plan/design/
// lanes-and-tools.md describes each endpoint.
import {
  type Brief,
  BriefInputSchema,
  type BriefProblem,
  type Label,
  type MatchResult,
  type SearchResult,
  type VectorHit,
} from "@pathfit/core";
import type { Card, FinishReason, LoomEvent, SessionStatus } from "@pathfit/loom";
import { z } from "zod";

export type {
  Brief,
  BriefInput,
  BriefProblem,
  EvidenceItem,
  Flag,
  JobMatch,
  Label,
  MatchResult,
  NearMiss,
  Opener,
  ParsedJob,
  ParsedSkill,
  Position,
  Profile,
  RequirementMatch,
  ReverseResult,
  SearchResult,
  Tier,
  VectorHit,
} from "@pathfit/core";
export type { Card, FinishReason, LoomEvent, SessionStatus };

/** The chat lanes. An unknown lane is an error, never a fallback (P06.AC3). */
export const LANES = ["builder", "hiring", "find_work"] as const;
export type LaneId = (typeof LANES)[number];

export const PROVIDER_IDS = ["openai", "gemini", "openrouter"] as const;

/** A match's labels, strongest first. */
export const LABELS = ["strong match", "match", "near miss", "partial"] as const;
export type ProviderName = (typeof PROVIDER_IDS)[number];

// Requests --------------------------------------------------------------------------------------

export const CreateSessionBody = z.object({
  /** Checked against the lane registry, so an unknown lane gets the registry's own error. */
  lane: z.string().min(1).max(40),
  /** A builder id (builder, find work) or company id (hiring); omitted for someone new. */
  subject: z.string().min(1).max(80).optional(),
  /** Hiring only: one of the company's posted jobs; the draft brief starts as that job (P12). */
  job: z.string().min(1).max(80).optional(),
});

export const SendMessageBody = z.object({ text: z.string().trim().min(1).max(20_000) });

export const AnswerBody = z.object({
  decision: z.enum(["confirm", "reject"]),
  /** The hash from the confirmation card; a confirm must send it back (D-012). */
  payloadHash: z.string().optional(),
});

export const ProviderSettingsBody = z.object({
  provider: z.enum(PROVIDER_IDS),
  model: z.string().min(1).max(120).optional(),
  apiKey: z.string().trim().min(8).max(400),
});

export const SearchBody = z.object({
  brief: BriefInputSchema,
  limit: z.number().int().min(1).max(100).default(20),
  /** Results to skip, for "show more". */
  offset: z.number().int().min(0).max(1000).default(0),
  /** Only results with this label; ranks stay their place in the full ranking. */
  label: z.enum(LABELS).optional(),
  /** Also return what vector search alone finds, with each builder's rank by route. */
  compare: z.boolean().default(false),
});

// Responses ---------------------------------------------------------------------------------------

export type { ApiErrorCode, StreamErrorKind } from "./errors.ts";

export interface ApiError {
  error: string;
  message: string;
  details?: unknown;
}

/** A named query a response ran (P08's Cypher fold). */
export interface QueryTrace {
  name: string;
  rows: number;
  ms: number;
}

/** `GET /api/queries/:name`: a query file's comment and the Cypher the store runs. */
export interface QueryText {
  name: string;
  comment: string;
  cypher: string;
  params: string[];
}

/** A brief as the API returns it: its embedding stays on the server. */
export type PublicBrief = Omit<Brief, "vector">;

/** `GET /api/jobs/:id/matches` */
export interface MatchesView {
  brief: PublicBrief;
  result: SearchResult;
  queries: QueryTrace[];
}

/** `GET /api/explain?job=&builder=` */
export interface ExplainView {
  brief: PublicBrief;
  result: MatchResult;
  queries: QueryTrace[];
}

/** A vector hit with where the same builder ranks by route. */
export type ComparedHit = VectorHit & {
  routeRank: number | null;
  label: Label | null;
  why: string | null;
};

/** A job post as people read it: the company, the place, the pay and the post's text (P12). */
export interface JobPostView {
  id: string;
  title: string;
  summary: string;
  description: string | null;
  responsibilities: string[];
  benefits: string[];
  posted_at: string | null;
  seniority: string | null;
  engagement: string | null;
  remote: string | null;
  budget: { min: number | null; max: number | null; unit: string | null; currency: string | null };
  company: {
    id: string;
    name: string;
    summary: string | null;
    size: string | null;
    industry: string | null;
  };
  city: { id: number; name: string; country: string } | null;
  requirements: { key: string; name: string; must: boolean; weight: number; minLevel: number }[];
  /** "seed:..." for the committed data, "exec:..." for a post made in chat. */
  src: string;
}

/** `GET /api/jobs/:id`: a stored job's brief and its post. */
export interface JobView {
  brief: PublicBrief;
  post: JobPostView;
}

/** One row of `GET /api/jobs`. */
export interface JobListItem {
  id: string;
  title: string;
  company_id: string;
  company: string;
  city: string | null;
  country: string | null;
  seniority: string | null;
  remote: string | null;
  engagement: string | null;
  posted_at: string | null;
  budget_min: number | null;
  budget_max: number | null;
  budget_unit: string | null;
  currency: string | null;
  must: string[];
  src: string;
}

/** `GET /api/jobs`: a page of posts, newest first, and how many match the filters. */
export interface JobList {
  jobs: JobListItem[];
  total: number;
}

/** `POST /api/search`: a typed brief's results, what it couldn't resolve, and the comparison. */
export interface SearchView {
  brief: PublicBrief;
  problems: BriefProblem[];
  result: SearchResult;
  vector?: ComparedHit[];
  queries: QueryTrace[];
}

/** `GET /api/jobs/:id/compare`: vector search's top 10, each with its rank by route. */
export interface CompareView {
  brief: PublicBrief;
  /** Builders ranked by route. */
  total: number;
  vector: ComparedHit[];
  top: { rank: number; id: string; name: string; label: Label; score: number }[];
  queries: QueryTrace[];
}

/** `GET /api/health`, the parts the UI reads. */
export interface HealthView {
  ok: boolean;
  store: {
    labels: Record<string, number>;
    relationships: Record<string, number>;
    bytesOnDisk: number;
    meta: Record<string, unknown> | null;
  };
  embedder: boolean;
  chat: boolean;
  provider: ProviderSettingsView;
}

export interface ProviderSettingsView {
  provider: ProviderName | null;
  model: string | null;
  /** Whether a key is held. The key itself never leaves the server (P06.AC4). */
  hasKey: boolean;
  /** Where the key came from: the server's environment or the settings form. */
  source: "env" | "settings" | null;
  providers: { id: ProviderName; defaultModel: string | undefined }[];
}

/** A server-sent event: Loom's events by type, then `done` when the run returns. */
export type ServerEvent =
  | LoomEvent
  | { type: "done"; session: string; status: SessionStatus; reason?: FinishReason };

export interface GraphNode {
  /** "Label:key", stable across calls. */
  id: string;
  label: string;
  key: string;
  props: Record<string, unknown>;
}

export interface GraphEdge {
  id: string;
  type: string;
  from: string;
  to: string;
  props: Record<string, unknown>;
}

export interface Neighbourhood {
  center: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** True when the node had more neighbours than the limit. */
  truncated: boolean;
}

/** `GET /api/nodes?q=`: a node found by its name or title. An alias finds its skill. */
export interface NodeHit {
  /** "Label:key", as `GET /api/graph?node=` takes it. */
  id: string;
  label: string;
  key: string;
  name: string;
  /** The alias the query matched ("Golang" for Go), or null. */
  alias: string | null;
  /** A builder's headline or a job's company. */
  detail: string | null;
}

/** The chat turn behind an `exec:` source. */
export interface ProvenanceOrigin {
  session: string;
  turn: number;
  user_entry: string;
  user_text: string;
  assistant_entry: string;
  tool: string;
  args_json: string;
  status: string;
}

/** `GET /api/provenance?src=`: where a `src` came from, and everything it wrote. */
export interface ProvenanceView {
  src: string;
  /** The chat turn, for an `exec:` source; null for seed data. */
  origin: ProvenanceOrigin | null;
  /** The seed Source node, for any other source. */
  source: GraphNode | null;
  nodes: GraphNode[];
  relationships: {
    type: string;
    from: string;
    fromName: string;
    to: string;
    toName: string;
    props: Record<string, unknown>;
  }[];
}

/**
 * `GET /api/context`: what a lane reads from the graph before every model step, as it reads now.
 * `facts` is the block the model gets; `queries` are the named queries that built it.
 */
export interface ContextView {
  lane: string;
  subject: string | null;
  session: string | null;
  facts: string;
  queries: QueryTrace[];
}

/** `GET /api/replay`: the recorded sessions, and which store they come from. */
export interface ReplayList {
  recording: string;
  sessions: SessionSummary[];
}

/** A session as the UI reloads it, and as the replay viewer shows a recorded one. */
export interface SessionSummary {
  id: string;
  lane: string;
  subject: string | null;
  title: string | null;
  created_at: string;
}

export interface ViewCall {
  callId: string;
  /** The execution's id: the facts it wrote carry `src: "exec:<executionId>"`. */
  executionId: string;
  name: string;
  args: unknown;
  status: string;
  resultText: string | null;
  isError: boolean;
  /** Cards the tool sent (results, explanations, saved profiles). */
  cards: Card[];
  /** The confirmation card's state, when the tool asked for one. */
  confirmation: {
    id: string;
    state: string;
    payloadHash: string;
    preview: unknown;
    expiresAt: string;
  } | null;
}

export type ViewItem =
  | { kind: "user"; turn: number; at: string; text: string }
  | {
      kind: "assistant";
      turn: number;
      at: string;
      text: string;
      provider: string | null;
      model: string | null;
      usage: { input: number; output: number };
      calls: ViewCall[];
    }
  | { kind: "cancel"; turn: number; at: string }
  | { kind: "turn_end"; turn: number; at: string; reason: string; error: string | null };

export interface SessionView {
  session: SessionSummary;
  status: SessionStatus;
  items: ViewItem[];
}
