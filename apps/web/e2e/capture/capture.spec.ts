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
  const ines = (await (await request.get(`/api/explain?job=${JOB}&builder=h-ines`)).json()) as {
    result: { label: string; score: number };
  };
  expect(ines.result, "start from the committed store: run pnpm video:reset").toMatchObject({
    label: "partial",
    score: 40,
  });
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

async function scrollTo(target: Locator): Promise<void> {
  await target.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" }));
  await hold(1400);
}

/** A turn has ended when the composer offers Send again (Stop shows while it runs). */
async function turnEnds(): Promise<void> {
  await expect(page.getByRole("button", { name: "Stop" })).toBeHidden();
}

test("b1: vector search puts Lena first, and Pathfit ranks her 102nd", async () => {
  await open("/");
  await expect(page.getByText("Drawing the route")).toHaveCount(0);
  await rec.start("b1-similarity");
  await hold(2500);
  rec.mark("hero");
  const problem = page.getByRole("region", { name: "The problem" });
  await scrollTo(problem);
  await expect(problem.locator(".landing-stat__route dd")).toHaveText("102nd");
  rec.mark("problem");
  await glide(problem.locator(".landing-slope"));
  await hold(5000);
  rec.mark("end");
  await rec.stop();
});

test("b2: Settings shows the key held, and no key on screen", async () => {
  await open("/settings");
  await expect(page.getByText(/^Key held for OpenAI/)).toBeVisible();
  for (const field of await page.locator("input[type=password]").all()) {
    await expect(field, "the key field stays empty").toHaveValue("");
  }
  await rec.start("b2-key");
  await hold(1200);
  await glide(page.getByText(/^Key held for OpenAI/));
  await hold(4000);
  rec.mark("end");
  await rec.stop();
});

test("b3: Inês's story becomes one card, and Confirm redraws her routes", async () => {
  await open(`/chat/new?lane=builder&as=h-ines`);
  const routes = page.getByRole("complementary", { name: /^Inês Duarte's routes to / });
  await expect(routes).toContainText("Partial");
  await rec.start("b3-builder");
  await hold(2000);
  rec.mark("typing");
  await say(INES_SAYS);
  rec.mark("sent");
  const card = page.getByRole("region", { name: /^Update Inês Duarte's profile/ });
  await expect(card.getByRole("button", { name: "Confirm" })).toBeVisible();
  await expect(card).toContainText("Kafka");
  await expect(card).toContainText("ClickHouse");
  rec.mark("card");
  await scrollTo(card);
  await hold(3500);
  await press(card.getByRole("button", { name: "Confirm" }));
  rec.mark("confirmed");
  await expect(card).toContainText("Saved");
  await turnEnds();
  await expect(routes).toContainText("Before this turn");
  await expect(routes.locator(".chat-fit__label .pf-pill")).toHaveText("Match");
  rec.mark("redrawn");
  await glide(routes.locator(".chat-fit__label"));
  await hold(4500);
  rec.mark("end");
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
  await hold(1500);
  await say("Which jobs fit me?");
  rec.mark("sent");
  const jobs = page.getByRole("region", { name: "Jobs card" });
  await expect(jobs).toBeVisible();
  rec.mark("card");
  for (const company of ["Wendcrest Learning", "Skellmere Pay", "Emberbrook Shield", "Fernquill"]) {
    await expect(jobs, `walkthrough 5:00 names ${company}`).toContainText(company);
  }
  await expect(jobs, "walkthrough 5:00 'AWS ... 25 more jobs'").toContainText(
    "Learning AWS would make you a match for 25 more jobs.",
  );
  await turnEnds();
  rec.mark("turn-end");
  await scrollTo(jobs);
  await hold(4000);
  rec.mark("end");
  await rec.stop();
});

test("b4: Fernquill's one line ranks 313, and Inês is explained down to her sentence", async () => {
  await open(`/chat/new?lane=hiring&as=h-c-fernquill`);
  await rec.start("b4-hiring");
  await hold(1500);
  await say("Let's find people for our Senior Analytics Engineer role.");
  rec.mark("sent");
  const results = page.getByRole("region", { name: "Results card" });
  await expect(results).toBeVisible();
  await expect(results, "cut 0:53 'ranks 313 builders'").toContainText("313 ranked");
  await expect(results.getByRole("listitem").first(), "cut 0:53 'Joris leads'").toContainText(
    "Joris van Dijk",
  );
  rec.mark("results");
  await turnEnds();
  rec.mark("turn-end");
  await scrollTo(results);
  await hold(3500);
  await say("Why is Inês Duarte a match?");
  rec.mark("asked");
  const explained = page.getByRole("region", { name: "Explanation card" });
  await expect(explained).toBeVisible();
  await expect(explained.locator("blockquote")).toContainText(INES_SAYS);
  rec.mark("explained");
  await turnEnds();
  rec.mark("turn-end-2");
  await scrollTo(explained.locator("blockquote"));
  await glide(explained.locator("blockquote"));
  await hold(4500);
  rec.mark("end");
  await rec.stop();
});

test("b5: the explorer walks from Inês's new skill to the turn that wrote it", async () => {
  await open("/explorer");
  const panel = page.getByRole("region", { name: "Selected" });
  await expect(panel).toContainText("Where it came from");
  await expect(panel.locator("blockquote")).toContainText(INES_SAYS);
  await expect(page.getByText("Drawing the graph")).toBeHidden();
  await expect(page.locator("canvas").first()).toBeVisible();
  await hold(1500);
  await rec.start("b5-explorer");
  await hold(2500);
  rec.mark("graph");
  await glide(panel.locator("blockquote"));
  await hold(3000);
  rec.mark("source");
  const fold = page.getByText(/^The Cypher behind the builder lane's context/);
  await scrollTo(fold);
  await press(fold);
  rec.mark("cypher");
  await hold(5000);
  rec.mark("end");
  await rec.stop();
});
