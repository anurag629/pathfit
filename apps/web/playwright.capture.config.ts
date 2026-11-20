// The video capture (P11.T04, D-053): the Devpost cut's beats on a real model, one clip per beat at
// 1920x1080 for the HyperFrames edit. Like the live check it runs against a server that already
// holds a key from .env, so nothing here types a key. Reset the store first:
//
//   pnpm video:reset                      prints the PATHFIT_URL to use
//   PATHFIT_URL=http://127.0.0.1:8789 pnpm video:capture
//
// Never in CI: it calls the provider on the user's key.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e/capture",
  outputDir: "e2e/.results-capture",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 600_000,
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
      // A 1280x720 page at 1.5x, so each frame is 1920x1080 (plan/video/script.md).
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1.5,
        colorScheme: "light",
      },
    },
  ],
});
