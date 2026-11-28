// P08 step 6: the browser check. It builds nothing itself: `pnpm web:e2e` builds the UI, then this
// boots `pnpm serve:scripted` (a scripted model on a throwaway copy of the store, D-048) and walks
// the screens in Chromium. No real provider is ever called.
import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PATHFIT_E2E_PORT ?? 8791);
const viewport = { width: 1280, height: 900 };
// P13.T08: Firefox and WebKit walk the key-free paths (ac1.spec.ts), and P08.T12 the Relate marks
// (brand.spec.ts), when PATHFIT_E2E_BROWSERS names them. CI installs both; a machine with only
// Chromium runs the Chromium project alone.
const others = (process.env.PATHFIT_E2E_BROWSERS ?? "").split(",").map((b) => b.trim());
const smoke = [
  { name: "firefox", device: devices["Desktop Firefox"] },
  { name: "webkit", device: devices["Desktop Safari"] },
]
  .filter((b) => others.includes(b.name))
  .map((b) => ({
    name: b.name,
    testMatch: ["ac1.spec.ts", "brand.spec.ts"],
    use: { ...b.device, viewport },
  }));

export default defineConfig({
  testDir: "e2e",
  // e2e/live calls a real provider: playwright.live.config.ts runs it, never this config.
  testIgnore: ["live/**", "capture/**"],
  outputDir: "e2e/.results",
  // One server, one store: the specs share it and run in order.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["list"], ["github"]] : [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport } }, ...smoke],
  webServer: {
    command: "node ../server/src/scripted.ts",
    env: { PATHFIT_PORT: String(port), DO_NOT_TRACK: "1" },
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: "ignore",
    stderr: "pipe",
  },
});
