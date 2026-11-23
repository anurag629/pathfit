// P12.AC2 to AC4 in a browser, on the scripted model (D-048): the Jobs page with no key, a post read
// in full, a hiring chat started from a posted job and from a post's page, a job description pasted
// into the chat, read, briefed, searched and posted, and the new post on the Jobs page and in the
// hiring picker at once. There is no form to fill: the chat does it (D-059).
import { expect, test } from "@playwright/test";
import { TEST_KEY } from "./support.ts";

test.describe.configure({ mode: "serial" });

const PASTED = `Senior Data Engineer

We run the analytics behind a grocery delivery app.

Requirements
- 5+ years building data pipelines
- ClickHouse and Kafka in production
- Python

Nice to have
- dbt

Hybrid from Berlin, full-time. EUR 80k-95k.`;

test("the Jobs page ranks every post for Inês, lists them newest first, and a post reads in full", async ({
  page,
}) => {
  await page.goto("/jobs");
  await expect(page.getByRole("heading", { name: "Jobs on Pathfit" })).toBeVisible();
  const posts = page.getByRole("list", { name: "Posts" });
  await expect(posts).toContainText("Wendcrest Learning");
  await expect(page.getByText(/posts reach your skills, of \d+ on Pathfit/)).toBeVisible();
  await expect(
    page.getByText(/^Learning .+ would make you a match for \d+ more jobs/),
  ).toBeVisible();

  await page.getByRole("tab", { name: "Newest first" }).click();
  await expect(page.getByText(/^\d+ posts on Pathfit$/)).toBeVisible();
  // Narrowing by skill or city is the find-work chat's job; the page says where it is (through
  // Settings when no key is held).
  await expect(page.getByRole("link", { name: "ask the find-work chat" })).toHaveAttribute(
    "href",
    /^\/(chat\/new\?lane=find_work&as=h-ines|settings\?next=%2Fchat%2Fnew%3Flane%3Dfind_work)/,
  );

  await page.goto("/jobs/h-j-analytics");
  await expect(page.getByRole("heading", { name: "Senior Analytics Engineer" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "The role" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What you'll do" })).toBeVisible();
  await expect(page.getByText("Employee assistance programme")).toBeVisible();
  const fit = page.getByRole("region", { name: "Your fit" });
  await expect(fit).toContainText("For Inês Duarte");
  await expect(fit).toContainText("ClickHouse");
});

test("a recruiter starts from a posted job: the chat holds its brief and searches", async ({
  page,
  request,
}) => {
  expect(
    (
      await request.put("/api/settings/provider", {
        data: { provider: "openai", apiKey: TEST_KEY },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/chat?lane=hiring");
  await expect(page.getByText("Senior Analytics Engineer", { exact: true })).toBeVisible();
  // The card for this post: a retry can find a second Fernquill post from the paste test below.
  await page
    .getByRole("list", { name: "Your posts" })
    .getByRole("listitem")
    .filter({ hasText: "Senior Analytics Engineer" })
    .getByRole("button", { name: "Search with this job" })
    .click();
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/);
  await expect(
    page.getByText("Find builders for our Senior Analytics Engineer post."),
  ).toBeVisible();
  await expect(page.getByText("That's the ranking for the brief.")).toBeVisible();
  const brief = page.getByRole("complementary", { name: "The brief this session holds" });
  await expect(brief).toContainText("Senior Analytics Engineer");
  await expect(brief).toContainText("ClickHouse");
});

test("a pasted job description is read and searched, then posted, and the post shows at once", async ({
  page,
  request,
}) => {
  expect(
    (
      await request.put("/api/settings/provider", {
        data: { provider: "openai", apiKey: TEST_KEY },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/chat?lane=hiring");
  await page.getByText("Describe it in chat").click();
  await page.getByRole("button", { name: "Start chat" }).click();
  await expect(page).toHaveURL(/\/chat\/new\?lane=hiring/);
  await page.getByLabel("Message").fill(PASTED);
  await page.getByLabel("Message").press("Enter");
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/);
  await expect(page.getByText("parse_job_description")).toBeVisible();
  await expect(page.getByText("That's the ranking for the brief.")).toBeVisible();
  await expect(
    page.getByRole("complementary", { name: "The brief this session holds" }),
  ).toContainText("Apache Kafka");

  // The first turn must have ended: a message sent while a turn streams is not taken.
  await expect(page.getByRole("button", { name: "Stop" })).toHaveCount(0);
  await page.getByLabel("Message").fill("Post it.");
  await page.getByLabel("Message").press("Enter");
  const card = page.getByRole("region", {
    name: /^Post "Senior Data Engineer, Grocery Analytics"/,
  });
  await card.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("Posted. It's on the Jobs page now.")).toBeVisible();

  // The new post is first on the Jobs page, newest first, and the hiring picker counts it.
  await page.goto("/jobs?order=newest");
  await expect(
    page.getByRole("list", { name: "Posts" }).getByRole("listitem").first(),
  ).toContainText("Senior Data Engineer, Grocery Analytics");
  await page.goto("/chat?lane=hiring");
  await expect(page.getByText("2 posts on Pathfit")).toBeVisible();
});

test("a post's page starts its company's hiring chat, which searches", async ({ page }) => {
  // The key is still held from the tests above.
  await page.goto("/jobs/h-j-analytics");
  await page.getByRole("button", { name: "Find builders in chat" }).click();
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/);
  await expect(
    page.getByText("Find builders for our Senior Analytics Engineer post."),
  ).toBeVisible();
  await expect(page.getByText("That's the ranking for the brief.")).toBeVisible();
});
