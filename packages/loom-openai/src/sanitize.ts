// P02.T03: makes a tool's JSON schema acceptable to a provider.
//
// Each provider gets a rule set. The rules start empty and are filled from what the live matrix
// shows each provider rejecting (plan/spikes/providers.md), so nothing is stripped on a guess.
// The rewrites are the usual ones for providers that accept only a subset of JSON Schema.
import type { JsonSchema } from "@pathfit/loom";
import type { ProviderId } from "./providers.ts";

export type { JsonSchema } from "@pathfit/loom";

export interface SanitizeRules {
  /** Inline `$ref`s that point into `$defs` or `definitions`, then drop those blocks. */
  inlineRefs?: boolean;
  /** `type: ["string", "null"]` becomes `type: "string", nullable: true`. */
  nullableTypes?: boolean;
  /** `const: x` becomes `enum: [x]`. */
  constToEnum?: boolean;
  /** Keywords removed wherever they appear. */
  drop?: string[];
}

export const RULES: Record<ProviderId, SanitizeRules> = {
  openai: {},
  gemini: {},
  openrouter: {},
};

export function sanitizeSchema(
  schema: JsonSchema,
  provider: ProviderId,
  rules: SanitizeRules = RULES[provider],
): JsonSchema {
  let out = structuredClone(schema);
  if (rules.inlineRefs) out = inlineRefs(out);
  return walk(out, rules) as JsonSchema;
}

function walk(node: unknown, rules: SanitizeRules): unknown {
  if (Array.isArray(node)) return node.map((n) => walk(n, rules));
  if (!node || typeof node !== "object") return node;
  const out: JsonSchema = {};
  for (const [key, value] of Object.entries(node)) {
    if (rules.drop?.includes(key)) continue;
    // Property names under `properties` are user data, not keywords, so they're never dropped.
    if (key === "properties" && value && typeof value === "object" && !Array.isArray(value)) {
      out[key] = Object.fromEntries(
        Object.entries(value).map(([name, sub]) => [name, walk(sub, rules)]),
      );
      continue;
    }
    out[key] = walk(value, rules);
  }
  if (rules.constToEnum && "const" in out) {
    out.enum = [out.const];
    delete out.const;
  }
  if (rules.nullableTypes && Array.isArray(out.type)) {
    const all = out.type as unknown[];
    const types = all.filter((t) => t !== "null");
    if (types.length === 1) {
      out.type = types[0];
      if (types.length < all.length) out.nullable = true;
    }
  }
  return out;
}

function inlineRefs(schema: JsonSchema): JsonSchema {
  const defs = {
    ...((schema.$defs as JsonSchema | undefined) ?? {}),
    ...((schema.definitions as JsonSchema | undefined) ?? {}),
  };
  const resolve = (node: unknown, depth: number): unknown => {
    if (depth > 20) throw new Error("schema $ref nesting is too deep (recursive schema?)");
    if (Array.isArray(node)) return node.map((n) => resolve(n, depth));
    if (!node || typeof node !== "object") return node;
    const obj = node as JsonSchema;
    if (typeof obj.$ref === "string") {
      const name = obj.$ref.replace(/^#\/(\$defs|definitions)\//, "");
      const target = defs[name];
      if (!target) throw new Error(`schema $ref ${obj.$ref} not found`);
      const { $ref: _ref, ...siblings } = obj;
      return resolve({ ...(target as JsonSchema), ...siblings }, depth + 1);
    }
    const out: JsonSchema = {};
    for (const [key, value] of Object.entries(obj)) {
      if (key === "$defs" || key === "definitions") continue;
      out[key] = resolve(value, depth);
    }
    return out;
  };
  return resolve(schema, 0) as JsonSchema;
}
