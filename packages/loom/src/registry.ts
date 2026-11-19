// P05.T04: the tool registry. Tools declare a zod input schema and a kind; lanes name the tools
// they may use. The registry, not the model, decides what runs: an unknown lane is an error, and
// a call to an unknown tool or one outside the lane is rejected with a reason the model can read.
import type { Store, Tx } from "@pathfit/relate-kit";
import { z } from "zod";
import type { SessionInfo } from "./entries.ts";
import { LoomError } from "./errors.ts";
import type { Card } from "./events.ts";
import type { JsonSchema, ToolSpec } from "./types.ts";

/** What a read or write tool's handler gets. Writes must set `src` on everything they create. */
export interface ToolContext {
  store: Store;
  session: SessionInfo;
  execId: string;
  /** "exec:<execId>", the provenance value for every node and relationship this call writes. */
  src: string;
  signal: AbortSignal;
  card(card: Card): void;
}

/** What a confirm tool's prepare step gets: reads only, nothing is written before the answer. */
export interface PrepareContext {
  store: Store;
  session: SessionInfo;
  signal: AbortSignal;
}

/** What a confirm tool's apply step gets: the transaction that also marks the call completed. */
export interface ApplyContext {
  tx: Tx;
  session: SessionInfo;
  execId: string;
  src: string;
  card(card: Card): void;
}

export interface ToolOutput {
  text?: string;
  data?: unknown;
  /** The tool ran but reports a problem the model should see and fix. */
  isError?: boolean;
}

export type Prepared<P> = { payload: P; preview: unknown } | { error: string };

interface ToolBase<S extends z.ZodType> {
  name: string;
  description: string;
  input: S;
}

export interface ActionTool<S extends z.ZodType = z.ZodType> extends ToolBase<S> {
  kind: "read" | "write";
  execute(args: z.output<S>, ctx: ToolContext): ToolOutput | Promise<ToolOutput>;
}

export interface ConfirmTool<S extends z.ZodType = z.ZodType, P = unknown> extends ToolBase<S> {
  kind: "confirm";
  /** Validates and normalizes the call into the payload the user will confirm. */
  prepare(args: z.output<S>, ctx: PrepareContext): Prepared<P> | Promise<Prepared<P>>;
  /** Writes exactly the stored payload, inside `ctx.tx`. */
  apply(payload: P, ctx: ApplyContext): ToolOutput | Promise<ToolOutput>;
}

export type Tool = ActionTool | ConfirmTool;

export function defineTool<S extends z.ZodType>(tool: ActionTool<S>): Tool;
export function defineTool<S extends z.ZodType, P>(tool: ConfirmTool<S, P>): Tool;
export function defineTool(tool: Tool): Tool {
  return tool;
}

export interface Lane {
  id: string;
  system: string | ((session: SessionInfo) => string);
  tools: string[];
  /** A facts block for the model, read from the graph on every step (engine.md). */
  facts?(store: Store, session: SessionInfo): Promise<string | undefined>;
}

export function defineLane(lane: Lane): Lane {
  return lane;
}

const TOOL_NAME = /^[a-zA-Z0-9_-]{1,64}$/;

/** The JSON schema a provider sees for a tool: zod's input schema without `$schema`. */
export function toolSpec(tool: Tool): ToolSpec {
  const { $schema: _, ...parameters } = z.toJSONSchema(tool.input, { io: "input" }) as JsonSchema;
  return { name: tool.name, description: tool.description, parameters };
}

export class ToolRegistry {
  private readonly tools = new Map<string, Tool>();
  private readonly lanes = new Map<string, Lane>();
  private readonly specCache = new Map<string, ToolSpec[]>();

  constructor(tools: Tool[], lanes: Lane[]) {
    for (const tool of tools) {
      if (!TOOL_NAME.test(tool.name)) throw new Error(`bad tool name ${JSON.stringify(tool.name)}`);
      if (this.tools.has(tool.name)) throw new Error(`tool ${tool.name} is defined twice`);
      if (toolSpec(tool).parameters.type !== "object") {
        throw new Error(`tool ${tool.name}'s input must be an object schema`);
      }
      this.tools.set(tool.name, tool);
    }
    for (const lane of lanes) {
      if (this.lanes.has(lane.id)) throw new Error(`lane ${lane.id} is defined twice`);
      for (const name of lane.tools) {
        if (!this.tools.has(name)) throw new Error(`lane ${lane.id} names unknown tool ${name}`);
      }
      this.lanes.set(lane.id, lane);
    }
  }

  lane(id: string): Lane {
    const lane = this.lanes.get(id);
    if (!lane) throw new LoomError("unknown_lane", `no lane ${JSON.stringify(id)}`);
    return lane;
  }

  get laneIds(): string[] {
    return [...this.lanes.keys()];
  }

  tool(name: string): Tool | undefined {
    return this.tools.get(name);
  }

  /** The tool specs a lane sends to the model. */
  specs(laneId: string): ToolSpec[] {
    const lane = this.lane(laneId);
    let specs = this.specCache.get(lane.id);
    if (!specs) {
      specs = lane.tools.map((name) => toolSpec(this.tools.get(name) as Tool));
      this.specCache.set(lane.id, specs);
    }
    return specs;
  }

  /** The registry's decision on a call: the tool and its parsed arguments, or why not. */
  decide(
    laneId: string,
    name: string,
    argumentsJson: string,
  ): { tool: Tool; args: unknown } | { reason: string } {
    const lane = this.lane(laneId);
    const tool = this.tools.get(name);
    if (!tool) return { reason: `There is no tool named ${name}.` };
    if (!lane.tools.includes(name)) {
      return { reason: `The tool ${name} isn't available in the ${lane.id} lane.` };
    }
    let raw: unknown;
    try {
      raw = argumentsJson.trim() === "" ? {} : JSON.parse(argumentsJson);
    } catch (error) {
      return { reason: `The arguments weren't valid JSON (${(error as Error).message}).` };
    }
    const parsed = tool.input.safeParse(raw);
    if (!parsed.success) {
      return { reason: `Invalid arguments for ${name}:\n${z.prettifyError(parsed.error)}` };
    }
    return { tool, args: parsed.data };
  }
}
