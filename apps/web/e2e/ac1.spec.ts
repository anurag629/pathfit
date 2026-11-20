// P08.AC1: with no key, a judge reaches structured search, a match path, a fact's provenance and
// the replay in three clicks or fewer from the start page. AC3 in the browser: errors read as
// words, never a blank page.
import { expect, type Page, test } from "@playwright/test";
import { dropKey, INES_SAYS, seedChat } from "./support.ts";

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ request }) => {
  // The recording the replay reads: Inês adds her pipeline (the scripted server replays its own
  // store). Then the key goes, so every path below runs as a judge with no key.
  await seedChat(request, "builder", "h-ines", INES_SAYS);
  await dropKey(request);
  expect((await (await request.get("/api/settings")).json()).hasKey).toBe(false);
});

type Click = (page: Page) => Promise<void>;

/** A path from the start page: no more than three clicks. */
async function walk(page: Page, clicks: Click[]): Promise<void> {
  expect(clicks.length).toBeLessThanOrEqual(3);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (const click of clicks) await click(page);
}

const nav =
  (name: string): Click =>
  (page) =>
    page.getByRole("navigation", { name: "Main" }).getByRole("link", { name }).click();

const searchJob: Click[] = [
  (page) => page.getByRole("link", { name: "Search the graph" }).click(),
  (page) => page.getByRole("button", { name: "Search", exact: true }).click(),
];

test.describe("no key, three clicks or fewer (P08.AC1)", () => {
  test("structured search: a stored job's ranked builders", async ({ page }) => {
    await walk(page, searchJob);
    await expect(page).toHaveURL(/\/results\?job=h-j-analytics/);
    const list = page.getByRole("region", { name: "Ranked builders" });
    await expect(list).toContainText("ranked");
    await expect(list.getByRole("button").first()).toBeVisible();
  });

  test("a match path: the top builder's routes, requirement by requirement", async ({ page }) => {
    await walk(page, searchJob);
    const map = page.getByRole("region", { name: /^Routes from / });
    await expect(map).toBeVisible();
    await expect(map.getByRole("group").first()).toHaveAttribute(
      "aria-label",
      /: (direct|alias|implies|near miss|missing)$/,
    );
  });

  test("a fact's provenance: Inês's chat-written skill back to her sentence", async ({ page }) => {
    await walk(page, [nav("Explorer")]);
    const panel = page.getByRole("region", { name: "Selected" });
    await expect(panel).toContainText("HAS_SKILL");
    await expect(panel).toContainText("Where it came from");
    await expect(panel.locator("blockquote")).toContainText(INES_SAYS);
  });

  test("the replay: the recorded turn, step by step, with the facts it wrote", async ({ page }) => {
    await walk(page, [
      nav("Replay"),
      (p) => p.getByRole("button", { name: "Next step" }).click(),
      (p) => p.getByRole("button", { name: "Next step" }).click(),
    ]);
    await expect(page.getByText(/^Step 3 of \d+$/)).toBeVisible();
    const facts = page.getByRole("complementary", { name: "Facts this step wrote" });
    await expect(facts).toContainText("BUILT");
    await expect(facts).toContainText("HAS_SKILL");
    await expect(facts.getByText("new").first()).toBeVisible();
  });
});

test.describe("errors read as words (P08.AC3)", () => {
  test("the states page shows every error code", async ({ page }) => {
    await page.goto("/states");
    expect(await page.getByRole("alert").count()).toBeGreaterThanOrEqual(30);
  });

  test("a screen asked for something that isn't there says so", async ({ page }) => {
    await page.goto("/explorer?node=Builder:nobody");
    await expect(page.getByText("Pick a node to explore")).toBeVisible();
    await page.goto("/chat/no-such-chat");
    await expect(page.getByRole("alert")).toContainText("That chat no longer exists");
    await page.goto("/replay?session=no-such-session");
    await expect(page.getByRole("alert")).toContainText("That chat no longer exists");
    await page.goto("/no/such/page");
    await expect(page.getByRole("alert")).toContainText("Not found");
  });

  test("with no key, a chat says how to add one", async ({ page }) => {
    await page.goto("/chat/new?lane=builder&as=h-ines");
    await expect(page.getByRole("alert")).toContainText("Chat needs a model key");
    await expect(page.getByRole("link", { name: "Add a key" })).toBeVisible();
  });
});
