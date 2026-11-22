---
id: P12
name: Data that reads as real, and job-first search
start: 2026-11-21
due: 2026-12-02
depends: [P04, P06, P08]
gate: G3
---

# P12 Data that reads as real, and job-first search

## Goal

Profiles and job posts that read like real ones in chat and on screen, built from a CC0 Kaggle job dataset and a public list of universities, with no data about any real person (D-056, D-057). Search that starts from what is on Pathfit: a candidate finds the posts that exist, and a recruiter starts from one of their posted jobs or from a pasted job description.

## Scope

In:
- Career ladders from the CC0 role titles and our own tracks. The LinkedIn profile sample was measured and dropped at its gate (D-057).
- Role texts and benefits from the CC0 job dataset.
- Real universities from Hipo's list (MIT).
- Generator v2 and the rebuilt store.
- A key-free Jobs page and job detail page.
- The hiring lane's job picker and job-description paste.
- The deterministic job-description parser.
- New people and companies appearing in the pickers.
- The records the rules ask for.

Out:
- Anything from the LinkedIn profile sample (D-057).
- Real companies as job posters.
- The job dataset's gender preference, contacts, CEOs and random columns.
- Accounts or logins.
- Closing or editing posts.

## Deliverables

- `data/sources/job-roles.json` and `data/sources/universities.json`, with the extractors in `tools/datagen/src/sources/`
- `packages/pathfit/src/match/mentions.ts` (one skill matcher for the import and the server) and `parse-job.ts`
- `data/pathfit.rl` v2 and its manifest
- `apps/web/src/pages/jobs.tsx` and `job.tsx`, the hiring start's job picker and paste box, and the brief form's paste box
- `data/sources/LICENSES.md` with the new data policy and one section per new source

## Acceptance

- [ ] P12.AC1 No record of a real person reaches the repo or the store, and nothing from the LinkedIn sample is used (D-057). Every company that posts a job is fictional. The job dataset's gender preference, contacts and CEO names are never read.
- [ ] P12.AC2 A recruiter can start a search from one of their posted jobs, or from a pasted job description. The brief shows the role before any search runs.
- [ ] P12.AC3 Without a key, a candidate can see every post on Pathfit at `/jobs`, ranked for them when acting as a builder. The find-work chat can answer questions about a post.
- [ ] P12.AC4 A post or profile created in chat appears in `/jobs`, in search and in the pickers without a restart. `docker compose down -v` returns to the committed seed.
- [ ] P12.AC5 The rebuilt store is deterministic and under 25 MB, and every golden, beat and docs test passes on it.

## Tasks

- [x] P12.T01 Sources: a streaming CSV reader, the Kaggle files checked by pin and never downloaded, Hipo's universities fetched and pinned, and one skill matcher shared with the server
- [x] P12.T02 `job-roles.json` from the CC0 job dataset: software roles only, a column allowlist, skills matched to the ontology
- [x] P12.T03 The LinkedIn sample's gate: counts shared by five or more people, reported to the author before the generator uses them. It gave two titles against about 25, so the sample is dropped (D-057)
- [x] P12.T04 `universities.json`: name and country only, for the countries in `cities.json`
- [x] P12.T05 Generator v2:
  - post bodies, `posted_at` and round budgets
  - career ladders from the CC0 role titles and our tracks, real universities, and at most one real earlier employer
  - the two aliases from the 2026-11-22 note, then `job-roles.json` derived again
  - full bodies for the hero jobs
  - the store rebuilt and every pin updated
- [x] P12.T06 Claude Design screens for `/jobs`, `/jobs/:id`, the hiring start and the brief paste box, approved by the author (D-018)
- [x] P12.T07 Server:
  - job list filters and a job detail endpoint
  - a hiring session seeded from a posted job
  - `/api/parse-job`
  - runtime people and companies in `/api/personas`
- [x] P12.T08 Lanes:
  - `parse_job_description` and the paste flow in hiring
  - `propose_job` carrying the post body
  - `read_job` in find work
  - scripted model scripts for both new flows
- [ ] P12.T09 Web: `/jobs` and `/jobs/:id`, the hiring job picker and paste box, the brief paste box, and the fuller builder panel, with e2e on the scripted model
- [ ] P12.T10 Records:
  - LICENSES data policy and sources
  - README data section and numbers
  - ARCHITECTURE
  - COMPLIANCE evidence
  - `pnpm docs:results`

## Detailed plan

Planned on 2026-11-21 in plan mode, after the author asked for real data and job-first search.

1. **What the datasets are.** I checked both through Kaggle's API and a byte-identical mirror of the job file.
   - **The job dataset** is CC0 and synthetic (Faker plus ChatGPT, by its author's account). It has 1.6M rows but only 376 roles, each with one description, one skills text and one responsibilities text. Every other column is drawn at random.
   - **The LinkedIn file** is a public-web scrape of about 1,000 real people, and its publisher states no license. Dropping names doesn't anonymize records this detailed, so only shared counts are used.
2. **Sources (T01 to T04).** The Kaggle files sit in `data/sources/raw/kaggle/` (gitignored) and are checked against their SHA-256 pins. The derived files are committed, so the build never needs the raw files or the network.
3. **Generator v2 (T05).**
   - The seed, the sizes and the cohorts don't change. Neither do the heroes' skills and roles, nor the embedding formula.
   - Job posts gain `description`, `responsibilities`, `benefits` and `posted_at`.
   - Builders gain careers, schools and certifications drawn from the counts, and role descriptions.
4. **Product (T06 to T09).**
   - Screens first, in Claude Design.
   - A hiring session can start from a posted job: the server checks POSTED and seeds the brief before the first turn.
   - The parser is deterministic and key-free. The hiring lane uses it as a tool, and the brief form uses it through `/api/parse-job`.
5. **Videos.** The renders made on 2026-11-21 show v1 numbers. They are recaptured after the freeze (P11.T11).

## Notes

- 2026-11-21:
  - The server and lanes landed before the data, because both work on the v1 store.
  - `POST /api/sessions` with `job` seeds the brief with `src: start:<session>`.
  - `GET /api/jobs` filters and pages newest first.
  - `GET /api/jobs/:id` carries the post, and `POST /api/parse-job` runs the parser.
  - `/api/personas` lists people and companies made in chat.
  - The lanes gained `parse_job_description`, `read_job` and the post body on `propose_job`.
  - The scripted model plays both new hiring flows. I checked them through the API on a scratch server: a started job searches at once, and a pasted JD is read, briefed and searched.
- 2026-11-22:
  - The author signed in to Kaggle, and both files were downloaded through their browser into `data/sources/raw/kaggle/` (gitignored). The job CSV is 1,743,166,140 bytes, the same as the mirror checked on 2026-11-21, and is pinned in `sources.json`.
  - `job-roles.json` has 31 software roles across seven tracks, 11 benefit bundles and 884 company names with sector and industry. 66 skill phrases match no skill, and nearly all are generic ("Database management", "Problem-solving skills"). Two aliases belong in `skills.yaml`: Structured Query Language for SQL, and Oracle for Oracle Database. They change the store, and `pnpm data:check` fails until it is rebuilt, so they land with T05's rebuild and `job-roles.json` is derived again then. Data Architect, System Administrator and Full-Stack Developer match no skill, so T05 gives them their track's skills.
  - The LinkedIn gate failed. 85 of the 1,000 profiles are in software, and only two titles reach five people. The sample is dropped (D-057), R12 is closed, and the extractor, its test and its pin are removed.
  - The author approved the four screens as drawn (T06).
  - Generator v2 (T05):
    - Every generated post has a body: "The role" in the second person, adapted from the dataset role that fits its stack, 3 to 6 bullets for "What you'll do", a benefit bundle, and `posted_at` within 45 days of 2026-11-20. A sentence or bullet that names a skill outside the post's stack is dropped. Salaries are rounded to 5,000.
    - Half the builders take their titles from a dataset role that fits their stack ("Senior ETL Developer"). Every role has a description, in the past tense once it ended.
    - In about a third of the careers, one earlier role moves to a real company in the same industry, so domain experience is unchanged. 256 real companies appear. They carry `real: true`, never post, and the server refuses them as a hiring subject.
    - Schools are real universities in the builder's country, more often in their city, with art, music, medical and theology schools left out. Every hero now has a hand-picked one, a description per role, and the four hero jobs have full posts (Fernquill's from the approved screen).
    - New fields are drawn from forked streams after each career. Summaries, headlines, titles of posts and every embedded text are unchanged, so the ranker's numbers hold: the beat checks (0.877, 313, Inês 40 to 66, Wendcrest 94) and the golden tests pass on the new store, and only the docs tables changed. The plan's 3 to 4 sentence "about" was dropped for that reason: the summary is in the vector and full-text indexes.
    - The store is 8.59 MB with 18,773 nodes (571 companies, 1,123 schools).
