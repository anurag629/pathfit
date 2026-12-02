// The chat flow in a browser, on the scripted model (D-048): Settings, the picker, a new chat whose
// first message turns into a confirmed card, a provider failing on cue, and Stop then pick up.
// The first message matters: it moves the chat from /chat/new to /chat/<id> mid-stream, which is
// where a remount once dropped the stream (step 5).
import { expect, test } from "@playwright/test";
import { INES_SAYS, TEST_KEY } from "./support.ts";

test.describe.configure({ mode: "serial" });

test("from the start page to a saved card, with the stream kept across the new chat's URL change", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Start chat" }).first().click();
  await expect(page).toHaveURL(/\/settings/);
  // An empty or cut-off key is caught before it reaches the server (Q-016).
  const save = page.getByRole("button", { name: "Save and continue" });
  await save.click();
  await expect(page.getByText("Paste a key first.")).toBeVisible();
  await page.getByLabel("API key").fill("abc");
  await save.click();
  await expect(page.getByText("Paste the whole key. It's longer than that.")).toBeVisible();
  await page.getByLabel("API key").fill(TEST_KEY);
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Key saved" })).toBeVisible();
  await page.goto("/chat");
  // As Joris: the specs before this one already saved this project for Inês, and the same
  // project told twice is refused (Q-027).
  await page.getByRole("combobox", { name: /^You are/ }).selectOption("h-joris");
  await page.getByRole("button", { name: "Start chat" }).click();
  await expect(page).toHaveURL(/\/chat\/new\?lane=builder&as=h-joris/);

  await page.getByLabel("Message").fill(INES_SAYS);
  await page.getByLabel("Message").press("Enter");
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/);
  const card = page.getByRole("region", { name: /^Update Joris van Dijk's profile/ });
  await expect(card.getByRole("button", { name: "Confirm" })).toBeVisible();
  await card.getByRole("button", { name: "Confirm" }).click();
  await expect(card).toContainText("Saved");
  await expect(page.getByText("Saved. What else have you built with Kafka?")).toBeVisible();

  // What the screen showed is what the graph stored.
  await page.reload();
  await expect(page.getByText(INES_SAYS)).toBeVisible();
  await expect(card).toContainText("Saved");
});

test("A new builder, from nothing, starts a new builder's chat, not Inês's (Q-042)", async ({
  page,
  request,
}) => {
  await page.goto("/chat?lane=builder");
  await page
    .getByRole("combobox", { name: /^You are/ })
    .selectOption({ label: "A new builder, from nothing" });
  await page.getByRole("button", { name: "Start chat" }).click();
  await expect(page).toHaveURL(/\/chat\/new\?lane=builder&as=$/);
  await page.getByLabel("Message").fill("Hello, I'm new here.");
  await page.getByLabel("Message").press("Enter");
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/);
  const id = new URL(page.url()).pathname.split("/").at(-1) as string;
  const body = (await (await request.get(`/api/sessions/${id}`)).json()) as {
    subject?: string;
    session?: { subject?: string };
  };
  expect(body.subject ?? body.session?.subject).toMatch(/^u-/);
});

test("Start chat waits until it knows a key is held", async ({ page }) => {
  // CI once clicked before the settings arrived, and a held key looked like none: Start chat went
  // to Settings. The key is held by now (the test above saved it); slow its read down.
  await page.route("**/api/settings", async (route) => {
    await new Promise((wake) => setTimeout(wake, 1500));
    await route.continue();
  });
  await page.goto("/chat");
  const start = page.getByRole("button", { name: "Start chat" });
  await expect(start).toBeDisabled();
  await start.click();
  await expect(page).toHaveURL(/\/chat\/new\?lane=builder/);
});

test("a provider failing mid-chat says what failed and points to Settings", async ({ page }) => {
  await page.goto("/chat/new?lane=builder&as=h-ines");
  await page.getByLabel("Message").fill("Please fail with auth now.");
  await page.getByLabel("Message").press("Enter");
  const alert = page.getByRole("alert").filter({ hasText: "The provider refused the key" });
  await expect(alert).toBeVisible();
  await expect(alert.getByRole("link", { name: "Open Settings" })).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("alert").filter({ hasText: "The provider refused the key" }),
  ).toBeVisible();
});

test("Stop ends a streaming turn, and Pick it up finishes it", async ({ page }) => {
  await page.goto("/chat/new?lane=builder&as=h-ines");
  await page.getByLabel("Message").fill("Tell me something slow.");
  await page.getByLabel("Message").press("Enter");
  await expect(page.getByText(/Line 1 of a slow scripted answer/)).toBeVisible();
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByText("This turn stopped before it finished")).toBeVisible();
  await page.getByRole("button", { name: "Pick it up" }).click();
  await expect(page.getByText(/Line 40 of a slow scripted answer/)).toBeVisible({
    timeout: 30_000,
  });
});
