// P13.T02: every route, the way a machine sees it. At phone and desktop width, in light and dark:
// no console error, no failed request, no sideways scroll, and (at desktop width, where contrast
// is the same at any width) no serious or critical axe finding. Then one walk through every route
// with reloads and back and forward. The scripted server never calls a provider.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { INES_SAYS, seedChat } from "./support.ts";

let builderChat = "";

test.beforeAll(async ({ request }) => {
  builderChat = await seedChat(request, "builder", "h-ines", INES_SAYS);
});

/** Every route a judge can reach, by a name and the path that shows it. */
const ROUTES: { name: string; path: () => string }[] = [
  { name: "landing", path: () => "/" },
  { name: "search", path: () => "/search" },
  { name: "search-brief", path: () => "/search?tab=brief" },
  { name: "results", path: () => "/results?job=h-j-analytics" },
  { name: "results-builder", path: () => "/results?job=h-j-analytics&b=h-ines" },
  { name: "results-vector", path: () => "/results?job=h-j-analytics&view=vector" },
  { name: "jobs", path: () => "/jobs" },
  { name: "jobs-newest", path: () => "/jobs?order=newest" },
  { name: "job", path: () => "/jobs/h-j-analytics" },
  { name: "chat-start", path: () => "/chat" },
  { name: "chat-start-hiring", path: () => "/chat?lane=hiring" },
  { name: "chat", path: () => `/chat/${builderChat}` },
  { name: "explorer", path: () => "/explorer" },
  { name: "replay", path: () => "/replay" },
  { name: "settings", path: () => "/settings" },
  { name: "states", path: () => "/states" },
];

const WIDTHS = [375, 1280] as const;

/** Console errors, uncaught exceptions and failed requests while a page is open. */
function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => problems.push(`exception: ${e.message}`));
  page.on("requestfailed", (r) => {
    // A request the page itself dropped on leaving (an SSE stream, a superseded fetch) isn't one.
    if (r.failure()?.errorText !== "net::ERR_ABORTED") {
      problems.push(`failed: ${r.url()} ${r.failure()?.errorText ?? ""}`);
    }
  });
  page.on("response", (r) => {
    if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`);
  });
  return problems;
}

async function settle(page: Page, name: string): Promise<void> {
  await page.waitForLoadState("networkidle");
  // The states page shows loading notices on purpose.
  if (name !== "states") await expect(page.locator(".pf-notice--loading")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

for (const theme of ["light", "dark"] as const) {
  for (const width of WIDTHS) {
    for (const route of ROUTES) {
      test(`${route.name} at ${width} px (${theme})`, async ({ page }) => {
        await page.addInitScript((t) => window.localStorage.setItem("pathfit-theme", t), theme);
        await page.setViewportSize({ width, height: 900 });
        const problems = watch(page);
        await page.goto(route.path());
        await settle(page, route.name);

        await expect(page.locator("main")).toBeVisible();
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflow, "no sideways scroll").toBeLessThanOrEqual(0);

        if (width === 1280) {
          const { violations } = await new AxeBuilder({ page }).analyze();
          const serious = violations
            .filter((v) => v.impact === "serious" || v.impact === "critical")
            .map(
              (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`,
            );
          expect(serious, "no serious or critical axe finding").toEqual([]);
        }

        expect(problems, "no console error or failed request").toEqual([]);
      });
    }
  }
}

test("every route survives a reload, and back and forward", async ({ page }) => {
  // About 47 navigations, each waiting for the network to settle: over a minute on a CI runner.
  test.setTimeout(240_000);
  const problems = watch(page);
  for (const route of ROUTES) {
    await page.goto(route.path());
    await settle(page, route.name);
    await page.reload();
    await settle(page, route.name);
    await expect(page.locator("main"), `${route.name} after a reload`).toBeVisible();
  }
  for (const route of [...ROUTES].reverse().slice(1)) {
    await page.goBack();
    await settle(page, route.name);
    await expect(page, `back to ${route.name}`).toHaveURL(new RegExp(`${literal(route.path())}$`));
    await expect(page.locator("main")).toBeVisible();
  }
  for (const route of ROUTES.slice(1)) {
    await page.goForward();
    await settle(page, route.name);
    await expect(page, `forward to ${route.name}`).toHaveURL(
      new RegExp(`${literal(route.path())}$`),
    );
  }
  expect(problems, "no console error or failed request").toEqual([]);
});

function literal(path: string): string {
  return path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
