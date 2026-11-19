// Lists each configured provider's chat models, to choose the defaults in providers.ts.
//
//   node tools/spike/providers/list-models.ts
//
// Reads keys from .env. Prints model ids only; keys are never printed.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { apiKey, PROVIDERS } from "@pathfit/loom-openai";
import OpenAI from "openai";
import { REPO_ROOT } from "../common.ts";

const envFile = join(REPO_ROOT, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const HIDE =
  /(embed|tts|audio|image|vision-preview|realtime|transcribe|moderation|whisper|dall-e|davinci|babbage|imagen|veo|lyria|aqa|search)/i;

for (const provider of Object.values(PROVIDERS)) {
  const key = apiKey(provider);
  if (!key) {
    console.log(`${provider.id}: no ${provider.keyEnv} in .env, skipped`);
    continue;
  }
  try {
    const client = new OpenAI({ apiKey: key, baseURL: provider.baseURL ?? null, maxRetries: 1 });
    const ids: string[] = [];
    for await (const model of client.models.list()) {
      const raw = model as unknown as { id: string; supported_parameters?: string[] };
      if (HIDE.test(raw.id)) continue;
      if (raw.supported_parameters && !raw.supported_parameters.includes("tools")) continue;
      ids.push(raw.id);
    }
    ids.sort();
    console.log(
      `${provider.id}: ${ids.length} chat models${provider.id === "openrouter" ? " with tools" : ""}`,
    );
    for (const id of ids) console.log(`  ${id}`);
  } catch (error) {
    console.log(`${provider.id}: listing failed: ${(error as Error).message}`);
  }
}
