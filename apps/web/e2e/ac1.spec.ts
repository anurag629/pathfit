// P08.AC1 as D-059 left it: with no key, a judge reaches the Jobs list, a match path, a fact's
// provenance and the replay in three clicks or fewer from the start page, and the chat says a key
// comes first. With a key (the scripted model), the hiring chat searches, its card opens the full
// ranking, and the ranking links back to the chat. AC3 in the browser: errors read as words, never
// a blank page.
import { expect, type Page, test } from "@playwright/test";
import { dropKey, INES_SAYS, seedChat, TEST_KEY } from "./support.ts";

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

test.describe("no key, three clicks or fewer (P08.AC1, D-059)", () => {
  test("the Jobs list: every post, ranked for the builder you pick", async ({ page }) => {
    await walk(page, [(p) => p.getByRole("link", { name: "Browse jobs" }).click()]);
    await expect(page).toHaveURL(/\/jobs$/);
    await expect(page.getByText(/posts reach your skills, of \d+ on Pathfit/)).toBeVisible();
    await expect(
      page.getByRole("list", { name: "Posts" }).getByRole("listitem").first(),
    ).toBeVisible();
  });

  test("a match path: a post's must-haves, each with the route that reaches it", async ({
    page,
  }) => {
    await walk(page, [
      nav("Jobs"),
      (p) => p.getByRole("list", { name: "Posts" }).getByRole("link").first().click(),
    ]);
    await expect(page).toHaveURL(/\/jobs\/[^/?]+/);
    const fit = page.getByRole("region", { name: "Your fit" });
    await expect(fit).toContainText("For Inês Duarte");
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
    await expect(page.getByRole("alert")).not.toContainText("no_key");
    await expect(page.getByRole("link", { name: "Add a key" })).toBeVisible();
  });

  test("with no key, picking a chat starts with adding one, not with an error (Q-010)", async ({
    page,
  }) => {
    await walk(page, [nav("Chat")]);
    await expect(page).toHaveURL(/\/chat$/);
    await expect(page.getByRole("alert")).toHaveCount(0);
    const steps = page.getByRole("list", { name: "Steps to start a chat" });
    await expect(steps.locator("[aria-current=step]")).toContainText("Add a model key");
    const key = page.getByRole("region", { name: "Model key" });
    await expect(key).toContainText("First, add a model key");
    await key.getByRole("link", { name: "Add a key" }).click();
    await expect(page).toHaveURL(/\/settings\?next=%2Fchat%3Flane%3Dbuilder/);
  });

  test("with no key, a lane card goes to Settings and then on to that lane (Q-017)", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("link", { name: /Start a hiring chat/ }).click();
    await expect(page).toHaveURL(/\/settings\?next=%2Fchat%3Flane%3Dhiring$/);
  });

  test("the old search page lands in the hiring chat (D-059)", async ({ page }) => {
    await page.goto("/search?tab=brief");
    await expect(page).toHaveURL(/\/chat\?lane=hiring$/);
  });
});

test.describe("with a key, matching happens in the hiring chat (D-059)", () => {
  test.beforeAll(async ({ request }) => {
    const set = await request.put("/api/settings/provider", {
      data: { provider: "openai", apiKey: TEST_KEY },
    });
    expect(set.ok()).toBe(true);
  });
  // The specs after this one start with no key, as a judge does.
  test.afterAll(async ({ request }) => dropKey(request));

  test("the chat searches, its card opens the full ranking, and the ranking goes back", async ({
    page,
  }) => {
    await walk(page, [
      (p) => p.getByRole("link", { name: "Run this search in the hiring chat" }).click(),
    ]);
    await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/);
    const chat = page.url();
    await expect(
      page.getByText("Find builders for our Senior Analytics Engineer post."),
    ).toBeVisible();
    const card = page.getByRole("region", { name: "Results card" });
    // The turn's reply streams in below the card and the chat keeps to the bottom, so the link
    // moves until the turn ends; WebKit's click once landed where the link had been.
    await expect(
      page.getByText("That's the ranking for the brief. Ask why anyone ranks where they do."),
    ).toBeVisible();
    await card.getByRole("link", { name: /^Open all \d+ with their routes$/ }).click();
    await expect(page).toHaveURL(/\/results\?brief=.+&session=/);
    await expect(page.getByRole("region", { name: "Ranked builders" })).toContainText("ranked");
    await expect(page.getByRole("region", { name: /^Routes from / })).toBeVisible();
    await expect(page.getByRole("region", { name: "Certifications" })).toBeVisible();
    await page.getByRole("link", { name: "Back to the chat" }).click();
    await expect(page).toHaveURL(chat);
    await expect(card).toBeVisible();
  });
});
