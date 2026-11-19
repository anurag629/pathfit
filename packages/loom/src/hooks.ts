// P05.T08: the three hooks. assembleContext builds what the model sees for a step (by default:
// the lane prompt, a facts block read from the graph, and the projected recent turns);
// transformToolResult makes the one text that goes to both the model and the UI (engine
// principle 6); onEvent receives every event of every run.
import type { Store } from "@pathfit/relate-kit";
import type { SessionInfo, StoredEntry } from "./entries.ts";
import type { LoomEvent } from "./events.ts";
import { project } from "./project.ts";
import type { Lane, ToolOutput } from "./registry.ts";
import type { Message, Provider } from "./types.ts";

export interface ContextInput {
  store: Store;
  session: SessionInfo;
  lane: Lane;
  /** The current turn and up to `historyTurns` turns before it, in order. */
  entries: StoredEntry[];
  provider: Provider;
}

export interface AssembledContext {
  system: string;
  messages: Message[];
}

export interface Hooks {
  assembleContext(input: ContextInput): Promise<AssembledContext>;
  transformToolResult(output: ToolOutput, call: { name: string; args: unknown }): string;
  onEvent(event: LoomEvent): void;
}

export async function defaultAssembleContext(input: ContextInput): Promise<AssembledContext> {
  const prompt =
    typeof input.lane.system === "function" ? input.lane.system(input.session) : input.lane.system;
  const facts = await input.lane.facts?.(input.store, input.session);
  return {
    system: facts ? `${prompt}\n\n## What the graph says now\n\n${facts}` : prompt,
    messages: project(input.entries, input.provider.id),
  };
}

/** The tool's text, or its data as JSON, cut to `maxChars`. */
export function defaultTransformToolResult(maxChars: number) {
  return (output: ToolOutput): string => {
    const text =
      output.text ?? (output.data === undefined ? "" : JSON.stringify(output.data, null, 1));
    return text.length > maxChars
      ? `${text.slice(0, maxChars)}\n[cut at ${maxChars} characters]`
      : text;
  };
}
