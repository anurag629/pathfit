// P08.AC4: the built screens, at the approved artboards' widths and in both themes, saved to
// e2e/screens/ to set beside the Claude Design canvas (D-047). CI keeps them as an artifact.
import { expect, type Page, test } from "@playwright/test";
import { INES_SAYS, seedChat } from "./support.ts";

let builderChat = "";
let hiringChat = "";

test.beforeAll(async ({ request }) => {
  builderChat = await seedChat(request, "builder", "h-ines", INES_SAYS);
  hiringChat = await seedChat(
    request,
    "hiring",
    "h-c-fernquill",
    "Find me someone for the Senior Analytics Engineer job.",
  );
});

/** Each approved artboard: its name, the path that shows it, and its width. */
const SCREENS: { name: string; path: () => string; width: number }[] = [
  { name: "landing", path: () => "/", width: 1280 },
  { name: "landing-phone", path: () => "/", width: 390 },
  { name: "settings", path: () => "/settings", width: 1280 },
  { name: "chat-start", path: () => "/chat", width: 1280 },
  { name: "builder-chat", path: () => `/chat/${builderChat}`, width: 1280 },
  { name: "hiring-chat", path: () => `/chat/${hiringChat}`, width: 1280 },
  { name: "search", path: () => "/search", width: 1280 },
  { name: "results", path: () => "/results?job=h-j-analytics&b=h-ines", width: 1280 },
  {
    name: "results-near-miss",
    path: () => "/results?job=h-j-analytics&label=near%20miss",
    width: 1280,
  },
  { name: "results-vector", path: () => "/results?job=h-j-analytics&view=vector", width: 1280 },
  { name: "route-phone", path: () => "/results?job=h-j-analytics&b=h-ines", width: 390 },
  { name: "jobs", path: () => "/jobs", width: 1280 },
  { name: "jobs-phone", path: () => "/jobs", width: 390 },
  { name: "job", path: () => "/jobs/h-j-analytics", width: 1280 },
  { name: "chat-start-hiring", path: () => "/chat?lane=hiring", width: 1280 },
  { name: "search-brief", path: () => "/search?tab=brief", width: 1280 },
  { name: "explorer", path: () => "/explorer", width: 1280 },
  { name: "replay", path: () => "/replay?step=3", width: 1280 },
  { name: "states", path: () => "/states", width: 1440 },
];

async function settle(page: Page, name: string): Promise<void> {
  await page.waitForLoadState("networkidle");
  // The states page shows loading notices on purpose.
  if (name !== "states") await expect(page.locator(".pf-notice--loading")).toHaveCount(0);
  // The explorer draws on a canvas after its chunk loads; fonts swap in.
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

for (const theme of ["light", "dark"] as const) {
  for (const screen of SCREENS) {
    test(`${screen.name} (${theme})`, async ({ page }) => {
      await page.addInitScript((t) => window.localStorage.setItem("pathfit-theme", t), theme);
      await page.setViewportSize({ width: screen.width, height: 900 });
      await page.goto(screen.path());
      await settle(page, screen.name);
      expect(await page.getByRole("alert").count(), "no error on a designed screen").toBe(
        screen.name === "states" ? await page.getByRole("alert").count() : 0,
      );
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, "no sideways scroll").toBeLessThanOrEqual(0);
      await page.screenshot({ path: `e2e/screens/${screen.name}-${theme}.png`, fullPage: true });
    });
  }
}
