# Video script

Filled in by [P11](../parts/P11-video.md). There are two videos, both built from footage of the running app with a generated voice (D-053):

- **The Devpost cut:** 2:00 hard limit, target 1:55. This is the video on the Devpost form, because the rules allow a demo video of up to 2 minutes.
- **The walkthrough:** about 8 minutes, with chapters. Unlisted on YouTube, linked from the README and the Devpost description.

Playwright drives the app and captures each beat (`apps/web/e2e/capture/capture.spec.ts`). The voice is Qwen3-TTS, run on Colab by `tools/video/tts.py`. HyperFrames builds the video in `video/devpost-cut/`. The narrator speaks in the third person, so one voice can describe both the builder and the company.

The voice describes what happens and never quotes the model, because replies vary a little between runs. Every number it says is on screen and checked (see "Numbers the voiceover says").

## Devpost cut (2:00)

About 230 spoken words. The voice sets each beat's length, and waits on the model are jump cuts, so the times below are targets. The lines are copied word for word into `video/devpost-cut/narration.json`, which is what the voice reads.

| Time | On screen | Says |
|---|---|---|
| 0:00 to 0:15 | Landing page, then scroll to the vector-versus-route chart. Lena's line drops from 1st to 103rd. | "Ask vector search for a ClickHouse engineer and Lena comes first. She sounds like the job, but there's no ClickHouse in her profile. Pathfit ranks her 103rd. It matches on routes through a graph, not on wording." |
| 0:15 to 0:23 | Settings: OpenAI selected, the key already held. | "Chat runs on your own model key. It stays in the server's memory and never touches the graph." |
| 0:23 to 0:53 | Builder chat as Inês. Her sentence is typed. The card with her new stations. Confirm. Her routes to Fernquill's role draw in, and Partial becomes Match. | "Meet Inês, a backend engineer in Lisbon. She tells the builder chat about her ad events pipeline, in plain words. Pathfit proposes one card: the project, plus Kafka and ClickHouse at level two, worked out from her dates. Nothing is saved until she confirms. Now her routes to Fernquill's analytics role redraw, and she's a match." |
| 0:53 to 1:23 | Hiring start as Fernquill: "Search with this job" on their Senior Analytics Engineer post, and the chat opens with "Find builders for our Senior Analytics Engineer post." The results card. Then "Why is Inês Duarte a match?" and the explanation card ending at her sentence. | "Now the other side. Fernquill is hiring. They pick their posted job. Pathfit builds the brief from it and ranks 316 builders by route. Joris leads, with both must-haves met directly. Why is Inês a match? Each route ends at her own words, from the chat a minute ago." |
| 1:23 to 1:41 | Explorer on Inês with the session layer on: her turn, the tool call, the execution, and dotted source edges to her new facts. Open the Cypher fold. | "The agent lives in the same graph. Here's its session: her turn, the tool call, and every fact it wrote, each pointing back to its source. And this is the Cypher the lane reads before every turn." |
| 1:41 to 1:55 | Terminal: `docker compose up`, then `relate --read-only -d data/pathfit.rl` with a count query. Back to the landing hero. | "It runs on your machine with docker compose up, and the whole graph is one file you can open with the Relate CLI. Every match is a route you can check." |

## Walkthrough (about 8 minutes)

The same story with room to explain. Each row is a YouTube chapter. The points become full narration lines in `video/walkthrough/narration.json` once the Devpost cut is approved (P11.T09).

| Start | Chapter | On screen | Points |
|---|---|---|---|
| 0:00 | What Pathfit is | The landing page, top to bottom | Hiring by keyword or embedding guesses. Pathfit shows every match as routes. One Relate graph holds builders, jobs and the agent's own sessions. Every person and company in it is made up. |
| 0:45 | Similarity isn't a skill | Search, Fernquill's job, then the "Vector search alone" toggle. Lena's summary and her missing ClickHouse route. | Her own summary is why the embedding ranks her first (0.877, the top of 2,012). Only 3 of the vector top 10 make Pathfit's top 10. |
| 1:45 | Routes, ranked | "Ranked by route" with Joris selected, his score breakdown, then the Cypher fold opened | The route tiers: the skill itself, an alias, an IMPLIES chain, a related skill. The score: 60 skills, 15 years, 15 place, 5 domain, 5 terms. Joris scores 95. The reach query returns 82 rows. |
| 2:45 | One skill away | The near-miss filter with Tomasz selected, then Agnieszka's interchange through Kafka Connect | A near miss never counts as a match. IMPLIES reaches the skill; RELATED_TO only gets you next to it. |
| 3:25 | Connect a model | Settings: the three providers, their notes, and the key held | Three providers, two of them free. The key is held in memory only and scrubbed from errors and logs. |
| 3:55 | The builder chat | Inês: her sentence, the card, Confirm, her routes redraw | Levels come from dated work, not self-rating. Nothing is written before Confirm, and Confirm writes exactly what the card showed. |
| 5:00 | Find work | The find-work chat as Inês: "Which jobs fit me?" | The jobs that fit after her chat: Wendcrest Learning (strong match, 94), Skellmere Pay (strong match, 88), Emberbrook Shield (match, 67) and Fernquill (match, 66). Learning AWS would make her a match for 25 more jobs. The ranker decides these; only the model's summary varies. |
| 5:40 | The hiring chat | Fernquill picks their posted job: brief, results, then explain Inês | The brief and each search run are nodes in the graph, with the ranks the agent saw. |
| 6:30 | The agent in the graph | Explorer: the domain, provenance and session layers, then the context Cypher | One query walks from any fact back to the sentence that produced it. |
| 7:10 | Replay | The replay screen | The session from this video is committed as `data/demo-session.rl`, so anyone can step through it and its facts. |
| 7:30 | Run it yourself | Terminal: clone, `docker compose up`, the Relate CLI on `data/pathfit.rl`, then the `inspect` profile | Why one committed file cloned into a directory store at boot. The `inspect` profile serves the live store read-only over Bolt, HTTP and MCP. |

## Numbers the voiceover says

Each one is on screen when it's said, and a check fails if the data stops saying it.

| Number | Where it shows | Held by |
|---|---|---|
| Lena 1st by similarity | Landing, "The problem": the stat and the slope chart | `tools/video/beats.test.ts` |
| Lena 103rd by route | The same stat ("By route 103rd") | `beats.test.ts`, and the capture asserts it on screen |
| Kafka and ClickHouse at level two | The confirmation card | `capture.spec.ts` |
| Inês partial (40), then match (66) | Her routes panel ("Partial, 40" struck through, then "Match 66") | `beats.test.ts` for 40, `capture.spec.ts` for 66 |
| 316 builders | The results card, "316 ranked" | `beats.test.ts` |
| Joris first, both must-haves direct, 95 | The results card's first row, his routes | `beats.test.ts` |
| 0.877, the top of 2,012 | The vector view | `beats.test.ts` |
| 3 of the vector top 10 | The landing text and the vector view | `beats.test.ts` |
| 82 rows | The reach query's fold | `beats.test.ts` |
| Inês's four jobs, AWS opening 25 | The find-work jobs card | `capture.spec.ts` |
| Agnieszka through Kafka Connect, Tomasz through Apache Druid | Their routes | `packages/pathfit/src/match/golden.test.ts` |

## Spoken names

The voice reads `say` in `narration.json`, and captions use `caption`. Names the model might misread are respelled in `say` only:

| Name | Said as |
|---|---|
| Inês | ee-NESH |
| Lena | LAY-na |
| Agnieszka | ag-NYESH-ka |
| Fernquill | FERN-kwill |
| 103rd | a hundred and third |
| 316 | three hundred and sixteen |
| CLI | C L I |
| PostgreSQL | Postgres ("Postgres-Q-L" came out garbled) |

Don't open a line on a respelled name. On 2026-11-21 the cut's builder line began "ee-NESH is..." and the voice laughed before the name (Whisper heard "Hehehe"), so it now opens "Meet Inês, ...". Mid-sentence the respelling reads cleanly.

## The key on screen

- The key comes only from `.env`, which Docker loads at boot. Nothing types a key into any field during capture.
- The Settings beat shows the provider and "key held", never the key. The masked field stays empty.
- After capture, the Settings frames are checked by eye, and the text of every frame is scanned for key prefixes (P11.T10).
- Server logs are redacted (D-042), so the terminal beat is safe. It's checked anyway.
- The secret scan on `data/demo-session.rl` (P11.T05) must find nothing.

## Before each capture

- `pnpm video:reset`: `docker compose down -v && docker compose up -d --wait`, so the store starts from the committed seed, then a check that the key is held, Inês is partial at 40, Lena is 103rd and 316 builders rank.
- The capture page is 1280x720 at 1.5x, so every clip is 1920x1080. Light theme.
- OpenAI `gpt-6-luna` for both videos. Four builder messages took 17 s there, against 52 s on OpenRouter's free model and 70 s on Gemini's.
