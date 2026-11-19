# Video script

Filled in by [P11](../parts/P11-video.md). There are two videos (D-046), both of the running app, both presented by the user with a voiceover:

- **The Devpost cut:** 2:00 hard limit, target 1:55. This is the video on the Devpost form, because the rules allow a demo video of up to 2 minutes.
- **The walkthrough:** about 8 minutes, with chapters. Unlisted on YouTube, linked from the README and the Devpost description.

Chat runs live on a real key pasted into Settings on camera. The field shows only asterisks. "Pasting the key on camera" below is the checklist for that.

The voiceover describes what happens and never quotes the model, because replies vary a little between takes.

## Devpost cut (2:00)

About 230 spoken words, roughly 120 to 140 a minute, which leaves room to breathe.

| Time | On screen | Says |
|---|---|---|
| 0:00 to 0:15 | Landing page, then scroll to the vector-versus-route chart. Lena's line drops from 1st to 102nd. | "Ask vector search for a ClickHouse engineer and Lena comes first. She sounds like the job, but there's no ClickHouse in her profile. Pathfit ranks her 102nd. It matches on routes through a graph, not on wording." |
| 0:15 to 0:25 | Start chat, Settings. Choose OpenAI, paste the key (asterisks), Save and continue. | "Chat runs on your own model key. I paste mine. It stays in the server's memory and never touches the graph." |
| 0:25 to 0:55 | Pick a chat: Builder, as Inês. Type her sentence. The card with her new stations. Confirm. Her routes to Fernquill's role draw in, and Partial becomes Match. | "I'm Inês, a backend engineer in Lisbon. I tell the builder chat about my ad events pipeline, in plain words. Pathfit proposes one card: the project, plus Kafka and ClickHouse at level two, worked out from my dates. Nothing is saved until I confirm. Now my routes to Fernquill's analytics role redraw, and I'm a match." |
| 0:55 to 1:25 | Hiring chat as Fernquill: "Let's find people for our Senior Analytics Engineer role." The results card. Then "Why is Inês Duarte a match?" and the explanation card ending at her sentence. | "Now the other side. I'm Fernquill, hiring. One line, and Pathfit builds the brief from our job and ranks 313 builders by route. Joris leads with both must-haves, and 52 more are one skill away. Why is Inês a match? Each route ends at her own words, from the chat a minute ago." |
| 1:25 to 1:43 | Explorer on Inês with the session layer on: her turn, the tool call, the execution, and dotted source edges to her new facts. Open the Cypher fold. | "The agent lives in the same graph. Here's its session: her turn, the tool call, and every fact it wrote, each pointing back to its source. And this is the Cypher the lane reads before every turn." |
| 1:43 to 1:58 | Terminal: `docker compose up`, then `relate --read-only -d data/pathfit.rl` with a count query. Back to the landing hero. | "It runs on your machine with docker compose up, and the whole graph is one file you can open with the Relate CLI. Every match is a route you can check." |

## Walkthrough (about 8 minutes)

The same story with room to explain. Each row is a YouTube chapter. "Points" are what to say in your own words, not lines to read.

| Start | Chapter | On screen | Points |
|---|---|---|---|
| 0:00 | What Pathfit is | The landing page, top to bottom | Hiring by keyword or embedding guesses. Pathfit shows every match as routes. One Relate graph holds builders, jobs and the agent's own sessions. Every person and company in it is made up. |
| 0:45 | Similarity isn't a skill | Search, Fernquill's job, then the "Vector search alone" toggle. Lena's summary and her missing ClickHouse route. | Her own summary is why the embedding ranks her first (0.877, the top of 2,012). Only 3 of the vector top 10 make Pathfit's top 10. |
| 1:45 | Routes, ranked | "Ranked by route" with Joris selected, his score breakdown, then the Cypher fold opened | The route tiers: the skill itself, an alias, an IMPLIES chain, a related skill. The score: 60 skills, 15 years, 15 place, 5 domain, 5 terms. The reach query returns 82 rows in 3.8 ms. |
| 2:45 | One skill away | The near-miss filter with Tomasz selected, then Agnieszka's interchange through Kafka Connect | A near miss never counts as a match. IMPLIES reaches the skill; RELATED_TO only gets you next to it. |
| 3:25 | Connect a model | Start chat, Settings, the provider notes, paste the key (asterisks), Save and continue | Three providers, two of them free. The key is held in memory only and scrubbed from errors and logs. |
| 3:55 | The builder chat | Inês: her sentence, the card, Confirm, her routes redraw | Levels come from dated work, not self-rating. Nothing is written before Confirm, and Confirm writes exactly what the card showed. |
| 5:00 | Find work | The find-work chat as Inês: "Which jobs fit me?" | The jobs that fit, the ones one skill away, and the skill that would open the most doors. Check the exact jobs in the dry run, since her chat changes them. |
| 5:40 | The hiring chat | Fernquill: brief, results, then explain Inês | The brief and each search run are nodes in the graph, with the ranks the agent saw. |
| 6:30 | The agent in the graph | Explorer: the domain, provenance and session layers, then the context Cypher | One query walks from any fact back to the sentence that produced it. |
| 7:10 | Replay | The replay screen | The session from this video is committed as `data/demo-session.rl`, so anyone can step through it and its facts. |
| 7:30 | Run it yourself | Terminal: clone, `docker compose up`, the Relate CLI on `data/pathfit.rl`, then the `inspect` profile | Why one committed file cloned into a directory store at boot. The `inspect` profile serves the live store read-only over Bolt, HTTP and MCP. |

## Pasting the key on camera

- Make a key only for recording, on a project with a low spending limit. Revoke it right after the last take, before anything is uploaded.
- Copy it before recording starts. The provider's key page never appears on screen.
- Record in a fresh browser profile with no extensions, and turn off the browser's offer to save passwords, so no popup shows anything about the field.
- Paste once. The field shows asterisks. Never switch it to show the key.
- In the edit, step through the frames around the paste and check that only asterisks show.
- Server logs are redacted (D-042), so the closing terminal shot is safe. Check it anyway.
- After the takes, the secret scan on `data/demo-session.rl` (P11.T05) must find nothing.

## Before each take

- `docker compose down -v && docker compose up`, so the store starts from the committed seed. This also forgets the key, so every take pastes it again, the same way.
- Browser window at 1280x720, light theme, zoom 100%.
- OpenAI `gpt-6-luna` for both videos. Four builder messages took 17 s there, against 52 s on OpenRouter's free model and 70 s on Gemini's.
