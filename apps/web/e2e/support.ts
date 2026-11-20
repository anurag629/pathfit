// What the browser specs share: chats seeded through the API, so the replay and the chat screens
// have something to show. The key is a made-up test value; the scripted server accepts any key and
// never calls a provider.
import { type APIRequestContext, expect } from "@playwright/test";

export const TEST_KEY = "sk-scripted-e2e-test-0000";
export const INES_SAYS =
  "Since March 2025 I've been building an ad events pipeline: Go services push the events through Kafka into ClickHouse.";

interface Event {
  type: string;
  card?: { kind: string; confirmationId: string; payloadHash: string };
}

function events(body: string): Event[] {
  return body
    .split("\n\n")
    .map((block) =>
      block
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trimStart())
        .join("\n"),
    )
    .filter(Boolean)
    .map((data) => JSON.parse(data) as Event);
}

/** One chat through the API: a message, and a confirm if it sent a card. Returns the session. */
export async function seedChat(
  request: APIRequestContext,
  lane: string,
  subject: string,
  text: string,
): Promise<string> {
  const set = await request.put("/api/settings/provider", {
    data: { provider: "openai", apiKey: TEST_KEY },
  });
  expect(set.ok()).toBe(true);
  const created = await request.post("/api/sessions", { data: { lane, subject } });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  const sent = await request.post(`/api/sessions/${id}/messages`, { data: { text } });
  const card = events(await sent.text()).find((e) => e.card?.kind === "confirmation")?.card;
  if (card) {
    const answered = await request.post(
      `/api/sessions/${id}/confirmations/${card.confirmationId}`,
      {
        data: { decision: "confirm", payloadHash: card.payloadHash },
      },
    );
    expect(events(await answered.text()).at(-1)?.type).toBe("done");
  }
  return id;
}

export async function dropKey(request: APIRequestContext): Promise<void> {
  expect((await request.delete("/api/settings/provider")).ok()).toBe(true);
}
