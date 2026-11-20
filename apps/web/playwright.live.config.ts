// The live check: the video's flow on a real model (G2, and the dry runs in P11). It runs against a
// server that already holds a key, usually the Docker image reading OPENAI_API_KEY from .env, so
// nothing here ever types a key. Start from the committed store each time, as before a take:
//
//   docker compose down -v && PATHFIT_PORT=8789 docker compose up -d --wait
//   PATHFIT_URL=http://127.0.0.1:8789 pnpm web:live
//
// Never in CI: it calls the provider on the user's key.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e/live",
  outputDir: "e2e/.results-live",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  // A real model turn takes seconds to a minute, and a hiring turn runs a search first.
  timeout: 300_000,
  expect: { timeout: 120_000 },
  reporter: [["list"]],
  use: {
    baseURL: process.env.PATHFIT_URL ?? "http://127.0.0.1:8787",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      // The recording size (plan/video/script.md, "Before each take").
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 720 } },
    },
  ],
});
