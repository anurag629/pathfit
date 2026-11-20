// `pnpm serve`: boots the store (cloning data/pathfit.rl on first run, D-007), loads the embedding
// model, and serves the API. Keys come from the environment (.env in development) or the settings
// endpoint, and stay in memory.
//
//   PATHFIT_STORE  the runtime store (default .data/store)
//   PATHFIT_PORT   port (default 8787)
//   PATHFIT_HOST   interface (default 127.0.0.1; Docker sets 0.0.0.0)
//   PATHFIT_WEB    the built UI (default apps/web/dist; served when it exists)
//   PATHFIT_REPLAY the recorded session the replay reads (default data/demo-session.rl)
import { existsSync } from "node:fs";
import { join, relative } from "node:path";
import { serve } from "@hono/node-server";
import { createRegistry, DDL, RUNTIME_DDL, SCHEMA_VERSION } from "@pathfit/core";
import { loadEmbedder, modelsDir } from "@pathfit/embed";
import { createLoom, LOOM_DDL } from "@pathfit/loom";
import { bootStore, installShutdown, openReadOnly, repoRoot } from "@pathfit/relate-kit";
import { createApp } from "./app.ts";
import { createLog } from "./log.ts";
import { ProviderSettings } from "./settings.ts";

const root = repoRoot() ?? process.cwd();
const envFile = join(root, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const settings = ProviderSettings.fromEnv();
const log = createLog({ secrets: () => settings.secrets() });

const seed = join(root, "data", "pathfit.rl");
const storePath = process.env.PATHFIT_STORE ?? join(root, ".data", "store");
if (!existsSync(storePath) && !existsSync(seed)) {
  // An empty store would serve an empty graph; say what's wrong instead.
  log.error("no store and no seed to clone it from", { seed, store: storePath });
  process.exit(1);
}
const { store, report } = await bootStore({
  seed,
  store: storePath,
  ddl: [...DDL, ...LOOM_DDL, ...RUNTIME_DDL],
  schemaVersion: SCHEMA_VERSION,
  log,
});
log.info("store ready", { cloned: report.cloned, ms: report.ms });

const models = modelsDir();
const model = models ? await loadEmbedder(models) : undefined;
if (!model)
  log.warn("no embedding model: typed searches skip the vector leg (run tools/models/fetch.mjs)");
const embed = model
  ? async (text: string) => Array.from((await model.embed([text]))[0] ?? [])
  : undefined;

const loom = createLoom({ store, registry: createRegistry(embed ? { embed } : {}), log });
const recording = process.env.PATHFIT_REPLAY ?? join(root, "data", "demo-session.rl");
const replay = existsSync(recording) ? openReadOnly(recording, { log }) : undefined;
const webDir = process.env.PATHFIT_WEB ?? join(root, "apps", "web", "dist");
const hasWeb = existsSync(join(webDir, "index.html"));
if (!hasWeb) log.warn("no built UI: serving the API only (run pnpm web:build)", { webDir });
const app = createApp({
  store,
  settings,
  log,
  loom,
  ...(embed ? { embed } : {}),
  ...(replay ? { replay, recording: relative(root, recording) || recording } : {}),
  ...(hasWeb ? { webDir } : {}),
});
const port = Number(process.env.PATHFIT_PORT ?? 8787);
const hostname = process.env.PATHFIT_HOST ?? "127.0.0.1";
const server = serve({ fetch: app.fetch, port, hostname }, (info) => {
  const view = settings.view();
  log.info("listening", {
    url: `http://${hostname}:${info.port}`,
    provider: view.provider,
    hasKey: view.hasKey,
  });
});

installShutdown(
  [
    { name: "http", close: () => new Promise<void>((resolve) => server.close(() => resolve())) },
    { name: "store", close: () => store.close(5000) },
  ],
  { log },
);
