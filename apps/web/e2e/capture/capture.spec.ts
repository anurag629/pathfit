// P11.T04: captures the running app for the videos (plan/video/script.md, D-053). It walks the
// Devpost cut's beats in order, plus find work for the walkthrough, against a server that already
// holds a key from .env (nothing here types a key), from a store `pnpm video:reset` just reset.
// Each beat is one clip at 1920x1080 in video/devpost-cut/footage/, with marks for the edit.
// It also asserts the numbers the voice says that exist only after Inês's chat.
import { expect, type Locator, type Page, test } from "@playwright/test";
import { INES_SAYS } from "../support.ts";
import { POINTER_SCRIPT, Recorder } from "./recorder.ts";

test.describe.configure({ mode: "serial" });

const JOB = "h-j-analytics";
const FOOTAGE = process.env.PATHFIT_FOOTAGE ?? "../../video/devpost-cut/footage";

let page: Page;
let rec: Recorder;
/** Where the pointer is, so it doesn't jump back to a corner after a navigation. */
let pointer = { x: 1100, y: 640 };

test.beforeAll(async ({ browser, request }) => {
  const settings = (await (await request.get("/api/settings")).json()) as { hasKey: boolean };
  expect(settings.hasKey, "the server needs the key from .env: run pnpm video:reset").toBe(true);
  page = await browser.newPage();
  await page.addInitScript(POINTER_SCRIPT);
  rec = new Recorder(page, FOOTAGE);
});

test.afterAll(async () => {
  await page?.close();
});

async function open(path: string): Promise<void> {
  await page.goto(path);
  await page.mouse.move(pointer.x, pointer.y);
}

async function hold(ms: number): Promise<void> {
  await page.waitForTimeout(ms);
}

/** Moves the pointer to the middle of `target` the way a hand would, then pauses on it. */
async function glide(target: Locator): Promise<void> {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error("nothing to point at");
  pointer = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(pointer.x, pointer.y, { steps: 28 });
  await hold(250);
}

async function press(target: Locator): Promise<void> {
  await glide(target);
  await target.click();
}

async function say(text: string): Promise<void> {
  const box = page.getByLabel("Message");
  await press(box);
  await box.pressSequentially(text, { delay: 30 });
  await hold(500);
  await box.press("Enter");
}

async function scrollTo(target: Locator, block: "center" | "start" = "center"): Promise<void> {
  await target.evaluate((el, at) => el.scrollIntoView({ behavior: "smooth", block: at }), block);
  await hold(1400);
}

/** A turn has ended when the composer offers Send again (Stop shows while it runs). */
async function turnEnds(): Promise<void> {
  await expect(page.getByRole("button", { name: "Stop" })).toBeHidden();
}

test("b1: vector search puts Lena first, and Pathfit ranks her 103rd", async () => {
  // The cut starts from the committed store. Later beats can be rerun alone with --grep.
  const ines = (await (
    await page.request.get(`/api/explain?job=${JOB}&builder=h-ines`)
  ).json()) as {
    result: { label: string; score: number };
  };
  expect(ines.result, "start from the committed store: run pnpm video:reset").toMatchObject({
    label: "partial",
    score: 40,
  });
  await open("/");
  await expect(page.getByText("Drawing the route")).toHaveCount(0);
  await rec.start("b1-similarity");
  await hold(3500);
  await rec.mark("hero");
  const problem = page.getByRole("region", { name: "The problem" });
  const text = problem.locator(".landing-problem");
  await scrollTo(text, "start");
  await expect(text, "cut 0:00 'Pathfit ranks her 103rd'").toContainText("Lena drops to 103rd");
  await rec.mark("text", { text, h2: text.locator("h2") });
  await hold(7000);
  const slope = problem.locator(".landing-slope");
  await scrollTo(slope, "start");
  await rec.mark("slope", { slope, lena: slope.getByText("Lena Hoffmann").first() });
  await hold(8000);
  const lena102 = slope.getByText("Lena Hoffmann").last();
  await scrollTo(lena102);
  await expect(slope, "cut 0:00 'Pathfit ranks her 103rd'").toContainText("#103");
  await rec.mark("further", { lena102, slope });
  await hold(8000);
  await rec.mark("end");
  await rec.stop();
});

test("b2: Settings shows the key held, and no key on screen", async () => {
  await open("/settings");
  const held = page.getByText(/^Key held for OpenAI/);
  await expect(held).toBeVisible();
  for (const field of await page.locator("input[type=password]").all()) {
    await expect(field, "the key field stays empty").toHaveValue("");
  }
  await rec.start("b2-key");
  await hold(1200);
  await glide(held);
  await rec.mark("held", { held, field: page.locator("input[type=password]").first() });
  await hold(22000);
  await rec.mark("end");
  await rec.stop();
});

test("b3: Inês's story becomes one card, and Confirm redraws her routes", async () => {
  await open(`/chat/new?lane=builder&as=h-ines`);
  const routes = page.getByRole("complementary", { name: /^Inês Duarte's routes to / });
  await expect(routes).toContainText("Partial");
  await rec.start("b3-builder");
  await rec.mark("start", { routes, composer: page.getByLabel("Message") });
  await hold(4500);
  await rec.mark("typing");
  await say(INES_SAYS);
  await rec.mark("sent");
  const card = page.getByRole("region", { name: /^Update Inês Duarte's profile/ });
  await expect(card.getByRole("button", { name: "Confirm" })).toBeVisible();
  await expect(card).toContainText("Kafka");
  await expect(card).toContainText("ClickHouse");
  await scrollTo(card);
  await rec.mark("card", {
    card,
    table: card.locator("table"),
    confirm: card.getByRole("button", { name: "Confirm" }),
  });
  await hold(14000);
  await press(card.getByRole("button", { name: "Confirm" }));
  await rec.mark("confirmed");
  await expect(card).toContainText("Saved");
  await turnEnds();
  await expect(routes).toContainText("Before this turn");
  await expect(routes.locator(".chat-fit__label .pf-pill")).toHaveText("Match");
  await rec.mark("redrawn", { label: routes.locator(".chat-fit__label"), routes });
  await glide(routes.locator(".chat-fit__label"));
  await hold(18000);
  await rec.mark("end");
  await rec.stop();

  const after = (await (
    await page.request.get(`/api/explain?job=${JOB}&builder=h-ines`)
  ).json()) as { result: { label: string; score: number } };
  expect(after.result, "script: 'match (66)' after her chat").toMatchObject({
    label: "match",
    score: 66,
  });
});

test("find work (walkthrough): the jobs that fit Inês now, and AWS as the biggest opener", async () => {
  await open(`/chat/new?lane=find_work&as=h-ines`);
  await rec.start("w-find-work");
  await hold(2500);
  await say("Which jobs fit me?");
  await rec.mark("sent");
  const jobs = page.getByRole("region", { name: "Jobs card" });
  await expect(jobs).toBeVisible();
  for (const company of ["Wendcrest Learning", "Skellmere Pay", "Emberbrook Shield", "Fernquill"]) {
    await expect(jobs, `walkthrough 5:00 names ${company}`).toContainText(company);
  }
  await expect(jobs, "walkthrough 5:00 'AWS ... 25 more jobs'").toContainText(
    "Learning AWS would make you a match for 25 more jobs.",
  );
  await rec.mark("card", { jobs });
  await turnEnds();
  await rec.mark("turn-end");
  await scrollTo(jobs);
  await rec.mark("scrolled", { jobs });
  await hold(22000);
  await rec.mark("end");
  await rec.stop();
});

test("b4: Fernquill picks their posted job, ranks 316, and Inês is explained down to her sentence", async () => {
  // P11.T11: the beat opens on the hiring start, where Fernquill picks the job they posted. The
  // chat opens with the job's brief and sends its first line on its own (P12.T09).
  // The click goes to Settings until the page knows a key is held, so the settings come first.
  const settingsRead = page.waitForResponse((r) => r.url().endsWith("/api/settings"));
  await open(`/chat?lane=hiring&as=h-c-fernquill`);
  await settingsRead;
  const post = page
    .getByRole("list", { name: "Your posts" })
    .getByRole("listitem")
    .filter({ hasText: "Senior Analytics Engineer" });
  const search = post.getByRole("button", { name: "Search with this job" });
  await expect(search).toBeVisible();
  await rec.start("b4-hiring");
  await hold(1800);
  // The post, held, then the button: the voice says "They pick their posted job" over it.
  await scrollTo(post);
  await rec.mark("picked", { post });
  await hold(900);
  await press(search);
  await expect(page).toHaveURL(/\/chat\/(new\?|[0-9a-f-]{36}$)/);
  await expect(
    page.getByText("Find builders for our Senior Analytics Engineer post.").first(),
  ).toBeVisible();
  await rec.mark("sent");
  const results = page.getByRole("region", { name: "Results card" });
  await expect(results).toBeVisible();
  await expect(results, "cut 0:53 'ranks 316 builders'").toContainText("316 ranked");
  await expect(results.getByRole("listitem").first(), "cut 0:53 'Joris leads'").toContainText(
    "Joris van Dijk",
  );
  await turnEnds();
  await rec.mark("turn-end");
  await scrollTo(results.getByText(/316 ranked/));
  await rec.mark("results", {
    results,
    meta: results.getByText(/316 ranked/),
    first: results.getByRole("listitem").first(),
  });
  await hold(14000);
  await say("Why is Inês Duarte a match?");
  await rec.mark("asked");
  const explained = page.getByRole("region", { name: "Explanation card" });
  await expect(explained).toBeVisible();
  await expect(explained.locator("blockquote")).toContainText(INES_SAYS);
  await turnEnds();
  await rec.mark("turn-end-2");
  await scrollTo(explained.locator("blockquote"));
  await glide(explained.locator("blockquote"));
  await rec.mark("explained", { explained, quote: explained.locator("blockquote") });
  await hold(12000);
  await rec.mark("end");
  await rec.stop();
});

test("b5: the explorer walks from Inês's new skill to the turn that wrote it", async () => {
  await open("/explorer");
  const panel = page.getByRole("region", { name: "Selected" });
  await expect(panel).toContainText("Where it came from");
  await expect(panel.locator("blockquote")).toContainText(INES_SAYS);
  await expect(page.getByText("Drawing the graph")).toBeHidden();
  const canvas = page.locator("canvas").first();
  await expect(canvas).toBeVisible();
  await hold(1500);
  await rec.start("b5-explorer");
  await rec.mark("graph", { canvas, panel, quote: panel.locator("blockquote") });
  await hold(6000);
  await glide(panel.locator("blockquote"));
  await hold(5000);
  // The first context fold is open by default: point at it, don't click it shut.
  const fold = page.locator(".explorer-context details.pf-query").first();
  await scrollTo(fold);
  await glide(fold.locator("summary"));
  await rec.mark("cypher", { fold });
  await hold(9000);
  await rec.mark("end");
  await rec.stop();
});
