# Questions for the organizer

Drafted for P00.T07 and posted on 2026-11-18 as a public forum topic: <https://relate.devpost.com/forum_topics/45915-a-few-clarifications-on-judging-stores-and-running-entries>. The forum is public, so the questions avoid saying what we're building. Replies are checked on a schedule and recorded below.

## What was posted

Title: A few clarifications on judging, stores and running entries

> Hi! A few questions so we build to the right target:
>
> 1. Judging: the overview page lists weighted criteria (Relate and connected context 30, functionality 25, usefulness 20, documentation 15, creativity 10), while section 5 of the official rules says the five criteria are weighted equally. Which one will the judges use?
> 2. Persistent store: is there a size limit for a Relate store committed to the repo? Is a `.rl` file of around 25 MB fine?
> 3. Running entries: is `docker compose up` acceptable as the main way to run a project, as long as the README also documents how to run it without Docker?
> 4. API keys: for entries that use an LLM, should we assume judges will supply their own API key, or should the core experience work without one?
> 5. Branding: section 8 of the rules mentions brand guidelines on the contest page, but we couldn't find them. May we use the Relate name and logo in our README and demo video?
>
> Thanks!

## Answers

Record each answer with its date and a link, and add a DECISIONS.md row if it changes the plan.

| Question | Answer | Date | Source |
|---|---|---|---|
| 1. Judging scheme | The overview page's weights: Relate and connected context 30, functionality and completeness 25, usefulness 20, documentation and reproducibility 15, creativity 10. Section 5 of the rules said "weighted equally" in error and now matches. | 2026-11-24 (US time; seen 2026-11-25) | <https://relate.devpost.com/forum_topics/45915-a-few-clarifications-on-judging-stores-and-running-entries#comment_413892> |
| 2. Store size | A file of about 25 MB is fine. No hard limit, but judges load stores into memory, so stay under 500 MB. GitHub blocks files over 100 MB in a normal commit, so a larger store needs Git LFS or a download link with README steps. | 2026-11-24 (US time; seen 2026-11-25) | <https://relate.devpost.com/forum_topics/45915-a-few-clarifications-on-judging-stores-and-running-entries#comment_413892> |
| 3. Docker as main run path | `docker compose up` is fine as the main way to run. Also document in the README how to run without Docker. | 2026-11-24 (US time; seen 2026-11-25) | <https://relate.devpost.com/forum_topics/45915-a-few-clarifications-on-judging-stores-and-running-entries#comment_413892> |
| 4. API keys | Judges supply their own keys. The README should say which provider and model are used and where the key goes, the repo should include a `.env.example`, and no real key may be committed. | 2026-11-24 (US time; seen 2026-11-25) | <https://relate.devpost.com/forum_topics/45915-a-few-clarifications-on-judging-stores-and-running-entries#comment_413892> |
| 5. Brand guidelines | The Relate name may always be used. The Relate logo and mascot may be used if they aren't modified. Section 8 now links to the Neo4j brand guidelines (<https://neo4j.design/40a8cff71/p/885563-logo>). | 2026-11-24 (US time; seen 2026-11-25) | <https://relate.devpost.com/forum_topics/45915-a-few-clarifications-on-judging-stores-and-running-entries#comment_413892> |
