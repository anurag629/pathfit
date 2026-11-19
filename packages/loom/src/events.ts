// P05.T08: what a run reports. `text_delta` is provisional (streamed before the response is
// committed); every other event is sent only after the transaction it describes has landed.
import type { FinishReason } from "./entries.ts";
import type { ExecutionStatus } from "./executions.ts";
import type { Usage } from "./types.ts";

/** A UI card a tool or the engine sends: a confirmation, a result list, a success note. */
export interface Card {
  kind: string;
  [key: string]: unknown;
}

export interface ConfirmationCard extends Card {
  kind: "confirmation";
  confirmationId: string;
  payloadHash: string;
  tool: string;
  preview: unknown;
  expiresAt: string;
}

export type LoomEvent =
  | { type: "conversation"; session: string; title: string }
  | { type: "text_delta"; session: string; text: string }
  | { type: "tool_call"; session: string; callId: string; name: string; args: unknown }
  | { type: "card"; session: string; callId: string; card: Card }
  | {
      type: "tool_done";
      session: string;
      callId: string;
      name: string;
      status: ExecutionStatus;
      text: string;
      isError: boolean;
    }
  | { type: "turn_end"; session: string; turn: number; reason: FinishReason; usage: Usage }
  | { type: "error"; session: string; kind: string; message: string };
