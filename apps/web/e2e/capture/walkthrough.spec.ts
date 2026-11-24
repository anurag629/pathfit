// P11.T09: the walkthrough's extra footage (plan/video/script.md, Walkthrough). The chat chapters
// reuse the Devpost cut's clips; these are the rest. Run after capture.spec.ts on the same store,
// so the explorer has Inês's chat facts:
//
//   PATHFIT_URL=... PATHFIT_FOOTAGE=../../video/walkthrough/footage pnpm video:capture walkthrough
//
// The replay test needs data/demo-session.rl in the image (pnpm video:save, then rebuild), and
// runs only when PATHFIT_REPLAY_READY=1.
import { expect, type Locator, type Page, test } from "@playwright/test";
import { INES_SAYS } from "../support.ts";
import { POINTER_SCRIPT, Recorder } from "./recorder.ts";

test.describe.configure({ mode: "serial" });

const JOB = "h-j-analytics";
const FOOTAGE = process.env.PATHFIT_FOOTAGE ?? "../../video/walkthrough/footage";
let page: Page;
let rec: Recorder;
let pointer = { x: 1100, y: 640 };

test.beforeAll(async ({ browser }) => {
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

async function scrollTo(target: Locator, block: "center" | "start" = "start"): Promise<void> {
  await target.evaluate((el, at) => el.scrollIntoView({ behavior: "smooth", block: at }), block);
  await hold(1500);
}

test("w01: the landing page, top to bottom", async () => {
  await open("/");
  await expect(page.getByText("Drawing the route")).toHaveCount(0);
  await rec.start("w-landing");
  await hold(4000);
  await rec.mark("hero");
  const sections = await page.locator("main.landing > section").all();
  for (const [i, section] of sections.slice(1).entries()) {
    await scrollTo(section);
    await rec.mark(`section-${i + 1}`);
    await hold(5500);
  }
  await rec.mark("end");
  await rec.stop();
});

test("w02: vector search alone ranks Lena first", async () => {
  await open(`/results?job=${JOB}&view=vector&b=h-lena`);
  const aside = page.getByRole("complementary", { name: "Lena Hoffmann" });
  await expect(aside).toBeVisible();
  await expect(page.getByText("0.877").first(), "walkthrough 0:45 '0.877'").toBeVisible();
  await rec.start("w-vector");
  await rec.mark("list", { aside, chart: page.locator(".results-vector") });
  await hold(6000);
  await glide(aside);
  await rec.mark("aside", { aside });
  await hold(14000);
  await rec.mark("end");
  await rec.stop();
});

test("w03: ranked by route, Joris first, and the query behind every route", async () => {
  await open(`/results?job=${JOB}&b=h-joris`);
  const detail = page.getByRole("region", { name: "Joris van Dijk's routes" });
  await expect(detail).toBeVisible();
  await rec.start("w-routes");
  await rec.mark("list", { detail, list: page.getByRole("region", { name: "Ranked builders" }) });
  await hold(10000);
  await glide(detail);
  await hold(14000);
  const fold = page.getByText(/^The Cypher behind these routes/);
  await scrollTo(fold, "center");
  await press(fold);
  await hold(800);
  await rec.mark("cypher", { fold: page.locator("details.pf-query[open]").last() });
  await hold(18000);
  await rec.mark("end");
  await rec.stop();
});

test("w04: Tomasz is one skill away; Agnieszka matches through Kafka Connect", async () => {
  await open(`/results?job=${JOB}&label=${encodeURIComponent("near miss")}&b=h-tomasz`);
  const tomasz = page.getByRole("region", { name: "Tomasz Ostrowiak's routes" });
  await expect(tomasz).toContainText("Apache Druid");
  await rec.start("w-near-miss");
  await rec.mark("tomasz", { detail: tomasz });
  await hold(16000);
  await open(`/results?job=${JOB}&b=h-agnieszka`);
  const agnieszka = page.getByRole("region", { name: "Agnieszka Wróbel's routes" });
  await expect(agnieszka).toContainText("Kafka Connect");
  await rec.mark("agnieszka", { detail: agnieszka });
  await hold(16000);
  await rec.mark("end");
  await rec.stop();
});

test("w09: the explorer's three layers, and the context Cypher", async () => {
  await open("/explorer");
  const panel = page.getByRole("region", { name: "Selected" });
  await expect(panel.locator("blockquote")).toContainText(INES_SAYS);
  await expect(page.getByText("Drawing the graph")).toBeHidden();
  const canvas = page.locator("canvas").first();
  await expect(canvas).toBeVisible();
  await hold(1500);
  await rec.start("w-explorer");
  const layers = page.getByRole("button", { name: "Agent session" });
  await rec.mark("graph", { canvas, panel, layers, quote: panel.locator("blockquote") });
  await hold(4000);
  for (const name of ["Agent session", "Provenance"]) {
    await press(page.getByRole("button", { name }));
    await hold(2200);
    await press(page.getByRole("button", { name }));
    await hold(2200);
  }
  await rec.mark("layers");
  await glide(panel.locator("blockquote"));
  await hold(5000);
  // The first context fold is open by default: point at it, don't click it shut.
  const fold = page.locator(".explorer-context details.pf-query").first();
  await scrollTo(fold, "center");
  await glide(fold.locator("summary"));
  await rec.mark("cypher", { fold });
  await hold(10000);
  await rec.mark("end");
  await rec.stop();
});

test("w10: the replay steps through the recorded session", async () => {
  test.skip(!process.env.PATHFIT_REPLAY_READY, "needs data/demo-session.rl in the image");
  await open("/replay");
  const next = page.getByRole("button", { name: "Next step" });
  await expect(next).toBeVisible();
  await rec.start("w-replay");
  await hold(4000);
  await rec.mark("start");
  for (let i = 0; i < 3; i++) {
    if (!(await next.isEnabled())) break;
    await press(next);
    await hold(3500);
  }
  await rec.mark("stepped");
  await hold(6000);
  await rec.mark("end");
  await rec.stop();
});
