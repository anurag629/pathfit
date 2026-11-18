// Local sentence embeddings with MiniLM, loaded only from the pinned files on disk (P02, D-024).
//
// The committed store's vectors are built on a Mac (P04) and search queries are embedded inside
// Docker on Linux, so this file is what both sides will share. It never touches the network:
// remote loading is off, and the model must already be in place (node tools/models/fetch.mjs).
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  AutoModel,
  AutoTokenizer,
  env,
  mean_pooling,
  type PreTrainedModel,
  type PreTrainedTokenizer,
} from "@huggingface/transformers";

/** The repo root: the nearest directory above this file holding pnpm-workspace.yaml. */
function findRepoRoot(): string {
  let dir = import.meta.dirname;
  while (!existsSync(join(dir, "pnpm-workspace.yaml"))) {
    const parent = dirname(dir);
    if (parent === dir) throw new Error("pnpm-workspace.yaml not found above @pathfit/embed");
    dir = parent;
  }
  return dir;
}

const REPO_ROOT = findRepoRoot();
const pin = JSON.parse(readFileSync(join(REPO_ROOT, "tools", "models", "pin.json"), "utf8"));

export const MODEL_ID: string = pin.repo;
export const MODEL_REVISION: string = pin.revision;
export const DIMENSIONS = 384;
/** sentence-transformers trains and runs this model at 256 tokens; the tokenizer file says 512. */
export const MAX_TOKENS = 256;

/**
 * Full precision. The 8-bit build was measured in P02 and rejected: its vectors moved by up to
 * 0.0099 cosine distance between macOS and Linux, ten times the 1e-3 budget (plan/spikes/providers.md).
 */
export const DTYPE = "fp32";

/** $PATHFIT_MODELS (the image uses /models), else .models/ in the repo, if the model is there. */
export function modelsDir(): string | undefined {
  const candidates = [process.env.PATHFIT_MODELS, join(REPO_ROOT, ".models")];
  for (const dir of candidates) {
    if (dir && existsSync(join(dir, MODEL_ID, "config.json"))) return dir;
  }
  return undefined;
}

export interface Embedder {
  /** Unit-length 384-dimension vectors, one per text, truncated at 256 tokens. */
  embed(texts: string[]): Promise<Float32Array[]>;
  /** Token count including the [CLS] and [SEP] markers, before truncation. */
  tokenCount(text: string): number;
}

export async function loadEmbedder(dir: string): Promise<Embedder> {
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = `${dir}/`;

  const options = { local_files_only: true } as const;
  const tokenizer: PreTrainedTokenizer = await AutoTokenizer.from_pretrained(MODEL_ID, options);
  const model: PreTrainedModel = await AutoModel.from_pretrained(MODEL_ID, {
    ...options,
    dtype: DTYPE,
    device: "cpu",
  });

  return {
    async embed(texts) {
      if (texts.length === 0) return [];
      const inputs = tokenizer(texts, { padding: true, truncation: true, max_length: MAX_TOKENS });
      const { last_hidden_state } = await model(inputs);
      const pooled = mean_pooling(last_hidden_state, inputs.attention_mask).normalize(2, -1);
      const data = pooled.data as Float32Array;
      return texts.map((_, i) => data.slice(i * DIMENSIONS, (i + 1) * DIMENSIONS));
    },
    tokenCount(text) {
      const ids = tokenizer(text).input_ids;
      return ids.dims[ids.dims.length - 1] ?? 0;
    },
  };
}

/** Cosine distance for unit vectors (1 minus the dot product), renormalizing in case of rounding. */
export function cosineDistance(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  return 1 - dot / Math.sqrt(na * nb);
}

/**
 * The form an embedding is stored in: a plain list rounded to 4 decimals. Relate keeps vector
 * properties at about 17 bytes per dimension; rounding cuts the committed store's vectors by 3.5x
 * (P04), and moves each value by at most 0.00005, far below anything that changes a ranking.
 */
export function forStore(vector: ArrayLike<number>): number[] {
  return Array.from(vector, (x) => Math.round(x * 1e4) / 1e4);
}
