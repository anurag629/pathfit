// P06: the HTTP API's shapes, shared by apps/server and the P08 UI. Request bodies are zod
// schemas, so the server validates exactly what the UI is typed against. plan/design/
// lanes-and-tools.md describes each endpoint.
import { BriefInputSchema } from "@pathfit/core";
import type { Card, FinishReason, LoomEvent, SessionStatus } from "@pathfit/loom";
import { z } from "zod";

export type { Card, FinishReason, LoomEvent, SessionStatus };

/** The chat lanes. An unknown lane is an error, never a fallback (P06.AC3). */
export const LANES = ["builder", "hiring", "find_work"] as const;
export type LaneId = (typeof LANES)[number];

export const PROVIDER_IDS = ["openai", "gemini", "openrouter"] as const;
export type ProviderName = (typeof PROVIDER_IDS)[number];

// Requests --------------------------------------------------------------------------------------

export const CreateSessionBody = z.object({
  /** Checked against the lane registry, so an unknown lane gets the registry's own error. */
  lane: z.string().min(1).max(40),
  /** A builder id (builder, find work) or company id (hiring); omitted for someone new. */
  subject: z.string().min(1).max(80).optional(),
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
  /** Also return what vector search alone finds, for the side-by-side. */
  compare: z.boolean().default(false),
});

// Responses ---------------------------------------------------------------------------------------

export interface ApiError {
  error: string;
  message: string;
  details?: unknown;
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
