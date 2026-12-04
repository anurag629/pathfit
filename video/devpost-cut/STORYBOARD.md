---
format: 1920x1080
duration: 104s
message: "Every match is a route you can check"
arc: Hook (similarity misleads) → Turn (routes) → Proof (builder, hiring lead, the graph) → Run it → Close
audience: hackathon judges who may not run the app
mode: collaborative
---

# Pathfit, the Devpost cut: storyboard v1

This video tells hackathon judges that every Pathfit match is a route you can check.

## Decisions

- **Message:** every match is a route you can check. The value lands in frame 2, the first narrated beat: "It matches on routes through a graph, not on wording."
- **Audience and arc:** judges who may never run the app. Hook (a vector index ranks the wrong person first), turn (routes), proof in three acts (the builder, the hiring lead, the graph underneath), how to run it, close.
- **Format:** 1920x1080, 30 fps, about 115 s (hard limit 120). Generated voiceover, no music. Captions burned in, so every scene keeps the bottom 17% clear.
- **The spine:** the app's own route line. It draws the Pathfit mark in the open (station, line, terminus). Between beats it sweeps left to right across the frame and drops a new station named for the next beat, so the line accumulates: Similarity, Your key, The builder, The hiring lead, The graph, Run it. In the close it returns as one whole line with every station on it.
- **Brand:** `frame.md`, taken from the app's tokens. Ground `#f6f7f4`, ink `#141d18`, one accent `#0a7653` (a route that holds). Blue, orange and purple appear only with their app meanings (implied, near miss, session). Barlow Semi Condensed for display, Public Sans for body and captions, IBM Plex Mono for commands.
- **Footage:** every app screen is a clip of the running app (`footage/`, captured by `apps/web/e2e/capture/capture.spec.ts`), shown in a window at 80% scale on the ground, top-aligned above the caption band. Only the terminal is rebuilt, from real captured output.
- **Bans:** no mocked-up UI, no invented numbers (a callout restates what the footage shows), no glow, gradient text or dark mode, no unlicensed sound. Neither the slideshow (a fresh card per beat, then frozen) nor the screensaver (motion that says nothing).
- **Held frames:** frame 4 holds still for a beat on "Match 66" after "she's a match". Frame 8 is the held close: nothing moves while the last line lands.
- **Truthfulness:** the footage is the app running on a real model (`gpt-6-luna`) from a reset store. Waits on the model are cut, and a small "model reply, cut" tick marks each cut. Every number spoken is checked by `tools/video/beats.test.ts` or the capture run.

## Video direction

- **Palette system:** ground everywhere; the window is surface with a 2 px rule border and the card shadow; callouts are direct-soft pills with ink text and a short green leader ending in a station dot that points at the element.
- **Motion grammar:** reveals land on the spoken cue, never front-loaded. Camera moves on footage are punch-ins (scale up to 1.35 on the region the voice names) and travels between regions, `power2.inOut`, 0.8 to 1.2 s. Entrances `power3.out`, 0.4 to 0.6 s. During a hold only the footage itself moves.
- **Seams:** the route sweep, 1.2 s, left to right: the line draws across the frame, a station drops with the next beat's name in display type, and the next scene's window rises under it. Frame 1 to 2 and frame 7 to 8 use the line too, so it threads every beat.
- **Audio identity:** the voice alone, and a soft station tick each time a station drops (a short sine pluck synthesized here with ffmpeg, so there's no license question). No music.

## Frame 1: The mark

- scene: The Pathfit mark draws itself on the ground: a station, the green route line, the square terminus, then the wordmark and "Hiring on a graph". Below it, the Relate logomark and "Built on Relate" hold still from the first frame (D-062)
- duration: 2.5s
- transition_in: cut
- status: outline
- voiceover: (none; the first line starts at 1.5 s)
- src: compositions/01-mark.html
- blueprint: logo-assemble-lockup (Adapt: the mark is the app's own station, line and terminus, drawn left to right)

Scene 1 (0.0–1.2 s): an open station circle pops in left of center; the green line draws rightward from it to a filled square terminus. Centered, about 40% of the frame width.
Scene 2 (1.2–2.5 s): "Pathfit" in display type slides up under the line, the dek fades in below; the line keeps its place and becomes the spine. Constraint: no logo glow, no spin. The Relate logomark is the unmodified file at its own proportions, on a cut, never faded, moved or recolored.

## Frame 2: Similarity isn't a skill

- scene: The landing page's comparison. A callout pins Lena's line: "1st by similarity", then it swaps to "103rd by route" as the voice says it
- duration: 15s
- transition_in: route sweep, station "Similarity"
- status: outline
- voiceover: "Ask vector search for a ClickHouse engineer and Lena comes first. She sounds like the job, but there's no ClickHouse in her profile. Pathfit ranks her 103rd. It matches on routes through a graph, not on wording."
- src: compositions/02-similarity.html
- footage: footage/b1-similarity.mp4 (hero at 0 s, the problem section from about 3 s)
- blueprint: device-surface-showcase (Adapt: the footage window is the hero; the camera pushes in on the comparison instead of cycling screens)

Scene 1 (0–3 s): the window rises on the landing hero; the footage scrolls to "The problem" on its own.
Scene 2 (3–8 s): on "Lena comes first", punch in to the slope chart; a callout pins her line: "Lena · 1st by similarity".
Scene 3 (8–11 s): on "no ClickHouse", a second callout: "no ClickHouse in her profile".
Scene 4 (11–15 s): on "103rd", the first callout's number swaps to "103rd by route" (hard cut on the word); pull back to the whole section as the value line lands. Constraint: the numbers on the callout are the ones on screen.

## Frame 3: Your key, in memory

- scene: Settings with "Key held for OpenAI · gpt-6-luna" and the key field empty. A callout: "held in server memory · never in the graph"
- duration: 7s
- transition_in: route sweep, station "Your key"
- status: outline
- voiceover: "Chat runs on your own model key. It stays in the server's memory and never touches the graph."
- src: compositions/03-key.html
- footage: footage/b2-key.mp4
- blueprint: device-surface-showcase (Adapt: a static hold with one push to the "Key held" line)

Scene 1 (0–2.5 s): the window settles on Settings; the pointer is already resting on "Key held for OpenAI".
Scene 2 (2.5–7 s): on "server's memory", punch in to the key panel; the callout pins it. Constraint: the key field stays in shot and empty, so the frame shows no key exists on screen.

## Frame 4: Inês tells it

- scene: The builder chat as Inês. Her sentence types in, the card arrives with Kafka and ClickHouse at level 2, the pointer presses Confirm, and her fit goes from "Partial, 40" struck through to "Match 66" as her routes redraw
- duration: 30s
- transition_in: route sweep, station "The builder"
- status: outline
- voiceover: "Meet Inês, a backend engineer in Lisbon. She tells the builder chat about her ad events pipeline, in plain words. Pathfit proposes one card: the project, plus Kafka and ClickHouse at level two, worked out from her dates. Nothing is saved until she confirms. Now her routes to Fernquill's analytics role redraw, and she's a match."
- src: compositions/04-builder.html
- footage: footage/b3-builder.mp4 (marks: typing 2.0, sent 7.1, card 10.5, confirmed 16.2, redrawn 18.0)
- blueprint: cursor-ui-demo (Adapt: the real app and its real pointer, the camera chasing each interaction with punch-ins on the footage)

Scene 1 (0–4 s): the window on the empty chat with her routes panel reading "Partial"; a name tag pins the panel: "Inês Duarte · Lisbon".
Scene 2 (4–9 s): her sentence types (real time); jump cut over the model's wait, with the "model reply, cut" tick.
Scene 3 (9–16 s): on "one card", punch in to the card's stations; callout on the table: "level 2 · from her dates".
Scene 4 (16–19 s): on "until she confirms", travel to the Confirm button; the pointer presses it.
Scene 5 (19–26 s): on "redraw", travel to the routes panel; the green lines draw in; punch in to "Partial, 40" struck through and "Match 66".
Scene 6 (26–30 s): held: nothing moves but the footage's own pointer; "she's a match" lands on Match 66.

## Frame 5: Fernquill hires

- scene: The hiring start as Fernquill: they pick their posted Senior Analytics Engineer job, and the chat opens with it. Then the results card ("316 ranked", Joris van Dijk first), the question "Why is Inês Duarte a match?", and the explanation ending in her own sentence in purple
- duration: 30s
- transition_in: route sweep, station "The hiring lead"
- status: outline
- voiceover: "Now the other side. Fernquill is hiring. They pick their posted job. Pathfit builds the brief from it and ranks 316 builders by route. Joris leads, with both must-haves met directly. Why is Inês a match? Each route ends at her own words, from the chat a minute ago."
- src: compositions/05-hiring.html
- footage: footage/b4-hiring.mp4 (marks: picked, sent, results, turn-end, asked, explained, turn-end-2)
- blueprint: prompt-type-submit-generate (Adapt: the real input and the real answer, twice; the waits are cut)

Scene 1 (0–6 s): the start page lists Fernquill's post; the pointer presses "Search with this job", the chat opens and sends its first line; jump cut to the results card.
Scene 2 (6–14 s): on "316", punch in to "316 ranked"; on "Joris leads", travel to his row and pin a callout: "both must-haves, direct".
Scene 3 (14–20 s): the question types; jump cut to the explanation card.
Scene 4 (20–30 s): on "her own words", punch in to the purple-ruled quote of her sentence and hold it. Constraint: the quote is footage, never retyped.

## Frame 6: The agent in the graph

- scene: The explorer on Inês: the purple session line (her turn, the tool call, the execution), dotted source edges to her new facts, and the panel quoting her sentence; then the Cypher fold opens
- duration: 18s
- transition_in: route sweep, station "The graph"
- status: outline
- voiceover: "The agent lives in the same graph. Here's its session: her turn, the tool call, and every fact it wrote, each pointing back to its source. And this is the Cypher the lane reads before every turn."
- src: compositions/06-graph.html
- footage: footage/b5-explorer.mp4 (marks: graph 2.5, source 5.5, cypher 9.5)
- blueprint: camera-journey (Adapt: one continuous journey over the footage, dive to the session line, travel down the dotted edges to the fact, land on the Cypher)

Scene 1 (0–5 s): the whole explorer; on "its session", dive to the purple line at the top of the graph.
Scene 2 (5–11 s): on "every fact it wrote", travel down the dotted edges to ClickHouse and across to the panel's quote.
Scene 3 (11–18 s): on "the Cypher", land on the opened fold and hold. Constraint: no drawn-over graph; the camera only moves over the real canvas.

## Frame 7: Run it yourself

- scene: A terminal, rebuilt from real captured output: `docker compose up` with the server's real boot lines, then `relate --read-only -d data/pathfit.rl "MATCH (n) RETURN labels(n)[0] AS label, count(*) AS n"` and its real table
- duration: 9s
- transition_in: route sweep, station "Run it"
- status: outline
- voiceover: "It runs on your machine with docker compose up, and the whole graph is one file you can open with the Relate CLI."
- src: compositions/07-run-it.html
- blueprint: typewriter-reveal (Adapt: two commands type in, and each one's real output cascades)

Scene 1 (0–4 s): on "docker compose up", the command types; the boot lines cascade, ending at "listening".
Scene 2 (4–9 s): on "one file", the relate command types; the label count table cascades in. Constraint: every line of output is from a real run, captured by a script, never written by hand.

## Frame 8: Every match is a route

- scene: The route line returns whole, with all six stations on it, and "Every match is a route you can check." above it, the repo link and "docker compose up" below, then Archie (the Relate mascot), the Relate logomark with "Built on Relate", and the trademark line
- duration: 5s
- transition_in: route sweep (the line gathers its stations)
- status: outline
- voiceover: "Every match is a route you can check."
- src: compositions/08-close.html
- blueprint: titlecard-reveal (Reproduce: one restrained move, then a still hold)

Scene 1 (0–1.2 s): the six stations slide together onto one line, left to right, ending at the terminus square.
Scene 2 (1.2–5 s): the line in display type rises above it; github.com/anurag629/pathfit and `docker compose up` in mono below. Then nothing moves. Constraint: no logo spin, no outro music. The Relate marks are there from the first frame of the card, unmodified and still: "Relate and its logo and mascot are trademarks of Neo4j, Inc. Pathfit isn't affiliated with or endorsed by Neo4j."
