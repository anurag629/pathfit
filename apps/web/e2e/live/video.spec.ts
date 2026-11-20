// G2 and the video's beats on a real model (plan/video/script.md). Inês tells the builder chat her
// story and confirms the card, and her routes to Fernquill's role redraw from Partial to a match.
// Find work lists her jobs. Fernquill's hiring chat ranks builders and explains Inês down to her
// own sentence, and the explorer shows the turn that wrote her facts. Replies vary between runs,
// so the checks are about what the screen shows and the graph stores, never the model's wording.
// Each beat saves a screenshot to e2e/screens-live/ for the storyboard (P11.T02).
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { INES_SAYS } from "../support.ts";

test.describe.configure({ mode: "serial" });

const JOB = "h-j-analytics";
const INES = "h-ines";
const FERNQUILL = "h-c-fernquill";

interface Explained {
  result: { label: string; score: number; requirements: { name: string; tier: string }[] };
}

async function inesFit(request: APIRequestContext): Promise<Explained["result"]> {
  const res = await request.get(`/api/explain?job=${JOB}&builder=${INES}`);
  expect(res.ok()).toBe(true);
  return ((await res.json()) as Explained).result;
}

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `e2e/screens-live/${name}.png` });
}

async function say(page: Page, text: string): Promise<void> {
  await page.getByLabel("Message").fill(text);
  await page.getByLabel("Message").press("Enter");
}

/** A turn has ended when the composer offers Send again (Stop shows while it runs). */
async function turnEnds(page: Page): Promise<void> {
  await expect(page.getByRole("button", { name: "Stop" })).toBeHidden();
}

test.beforeAll(async ({ request }) => {
  const settings = (await (await request.get("/api/settings")).json()) as { hasKey: boolean };
  expect(settings.hasKey, "the server needs a real key: put OPENAI_API_KEY in .env").toBe(true);
  const before = await inesFit(request);
  expect(
    before.label,
    "start from the committed store: docker compose down -v, then up again",
  ).toBe("partial");
});

test("beat 2: Inês's story becomes one card, and Confirm redraws her routes", async ({
  page,
  request,
}) => {
  await page.goto(`/chat/new?lane=builder&as=${INES}`);
  const routes = page.getByRole("complementary", { name: /^Inês Duarte's routes to / });
  await expect(routes).toContainText("Partial");
  await shot(page, "1-builder-before");

  await say(page, INES_SAYS);
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/);
  const card = page.getByRole("region", { name: /^Update Inês Duarte's profile/ });
  await expect(card.getByRole("button", { name: "Confirm" })).toBeVisible();
  await expect(card).toContainText("Kafka");
  await expect(card).toContainText("ClickHouse");
  await shot(page, "2-builder-card");

  // Nothing is written before Confirm.
  expect((await inesFit(request)).label).toBe("partial");
  await card.getByRole("button", { name: "Confirm" }).click();
  await expect(card).toContainText("Saved");
  await turnEnds(page);
  await expect(routes).toContainText("Before this turn");
  await expect(routes.locator(".chat-fit__label .pf-pill")).toHaveText(/^(Match|Strong match)$/);
  await shot(page, "3-builder-saved");

  const after = await inesFit(request);
  expect(["match", "strong match"]).toContain(after.label);
  for (const name of ["Apache Kafka", "ClickHouse"]) {
    const req = after.requirements.find((r) => r.name === name);
    expect(req?.tier, `${name} should now be reached`).toMatch(/^(direct|alias|implies)$/);
  }

  // What the screen showed is what the graph stored.
  await page.reload();
  await expect(page.getByText(INES_SAYS)).toBeVisible();
  await expect(card).toContainText("Saved");
});

test("find work: the jobs that fit Inês now", async ({ page }) => {
  await page.goto(`/chat/new?lane=find_work&as=${INES}`);
  await say(page, "Which jobs fit me?");
  const jobs = page.getByRole("region", { name: "Jobs card" });
  await expect(jobs).toBeVisible();
  await turnEnds(page);
  await expect(jobs.getByRole("listitem").first()).toBeVisible();
  await shot(page, "4-find-work");
});

test("beat 3: Fernquill's one line ranks builders, and Inês is explained down to her sentence", async ({
  page,
}) => {
  await page.goto(`/chat/new?lane=hiring&as=${FERNQUILL}`);
  await say(page, "Let's find people for our Senior Analytics Engineer role.");
  const results = page.getByRole("region", { name: "Results card" });
  await expect(results).toBeVisible();
  await turnEnds(page);
  await expect(results).toContainText("ranked");
  await expect(
    page.getByRole("complementary", { name: "The brief this session holds" }),
  ).toContainText("ClickHouse");
  await shot(page, "5-hiring-results");

  await say(page, "Why is Inês Duarte a match?");
  const explained = page.getByRole("region", { name: "Explanation card" });
  await expect(explained).toBeVisible();
  await turnEnds(page);
  await expect(explained.locator("blockquote")).toContainText(INES_SAYS);
  await explained.scrollIntoViewIfNeeded();
  await shot(page, "6-hiring-explained");
});

test("beat 4: the explorer walks from Inês's new skill to the turn that wrote it", async ({
  page,
}) => {
  await page.goto("/explorer");
  const panel = page.getByRole("region", { name: "Selected" });
  await expect(panel).toContainText("Where it came from");
  await expect(panel.locator("blockquote")).toContainText(INES_SAYS);
  // The canvas is a lazy chunk: wait for it, and for the layout to settle, before the picture.
  await expect(page.getByText("Drawing the graph")).toBeHidden();
  await expect(page.locator("canvas").first()).toBeVisible();
  await page.waitForTimeout(1500);
  await shot(page, "7-explorer");
});
