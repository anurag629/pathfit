# Submission requirements

This merges every requirement from three places: the overview page's "Requirements" section, official rules sections 3 and 4, and the organizer's forum post about the GitHub topic. Where two sources differ, the stricter version is used here. Sources:

- Overview: <https://relate.devpost.com/>
- Official rules: <https://relate.devpost.com/rules>
- Forum post: <https://relate.devpost.com/forum_topics/45874-required-add-the-relate-topic-to-your-github-repo>

The organizer's own one-line test: "Judges should be able to clone it, run it, and see your graph without asking you anything."

## Master checklist

Column "From" says where the requirement appears: O is the overview page, R is the official rules, F is the forum post.

### Repository

| Done | Requirement | From | Required? |
|---|---|---|---|
| [ ] | Public GitHub repository | O, R | Required |
| [ ] | GitHub topic `relate` on the repo | O, R, F | Required. Missing it can make the entry incomplete. |
| [ ] | GitHub topic `relate-neo4j-hackathon` | O, R, F | Recommended |
| [ ] | GitHub topic `relatedb` | F | Optional, suggested in the forum post only |
| [ ] | Repo stays public and tagged until winners are announced (Dec 17, 2026) | R | Required |
| [ ] | Open-source license (MIT or Apache-2.0 suggested) | R | Encouraged |
| [ ] | First commit dated on or after Nov 11, 2026 (new project) | R | Required |
| [ ] | Reused earlier code or libraries disclosed | R | Required if any |

### README

| Done | Requirement | From | Required? |
|---|---|---|---|
| [ ] | README explains setup and use | O, R | Required |
| [ ] | README answers "how are you using Relate, and why?" | O | Required by the overview |
| [ ] | README states the Relate mode (in memory, directory, or single file) and why | O | Required by the overview |
| [ ] | README says what the graph models | O | Template field |
| [ ] | README gives prerequisites, install steps, and the commands to reach a first result | O, R | Required |
| [ ] | README gives the path to the persistent store in the repo | O | Template field |
| [ ] | README follows the organizer's template (below) | O | Strongly implied |

### Running code and data

| Done | Requirement | From | Required? |
|---|---|---|---|
| [ ] | Working code with Relate actually running (or "the prompts you used", but see the note below) | O | Required |
| [ ] | Meaningful use of Relate (CLI, embedded, WASM, MCP, Bolt, HTTP, hybrid retrieval, or Neo4j/Aura connection) | R | Required |
| [ ] | A persistent Relate store (a directory or a single `.rl` file) that judges can inspect | O | Required by the overview |
| [ ] | Store committed to the repo, or at least shown in the demo | O | Required by the overview |
| [ ] | No sensitive, regulated or production data in the store | R | Required |
| [ ] | Third-party datasets, models and assets used within their licenses | R | Required |

On prompts: the checklist accepts "working code (or the prompts you used)", but the "Good to know" box says entries that are only prompts or AI-generated text, with no running Relate integration, won't be considered. So prompts can describe how you built it, but there must be a real running Relate integration.

### Devpost submission form

| Done | Requirement | From | Required? |
|---|---|---|---|
| [ ] | Registered for the hackathon on Devpost | R | Required |
| [ ] | Project title | R | Required |
| [ ] | Description: the use case, what connects to what, and why it's useful | O, R | Required |
| [ ] | Link to the public GitHub repo | O, R | Required |
| [ ] | Demo video, 1 to 2 minutes (screen share or presentation is fine), or a link to a working demo | O, R | Required (see note) |
| [ ] | Screenshots | R | Optional, "if useful" |
| [ ] | Statement of which Relate capabilities, third-party tools and AI tools the project uses | R | Required |
| [ ] | Description of any significant AI use in development | R | Required |
| [ ] | Disclosure of reused earlier code | R | Required if any |
| [ ] | All team members listed (one person submits for the team) | R | Required for teams |
| [ ] | Submitted before Fri Dec 11, 2026, 6:00 PM PST | R | Required |

On the demo: the overview asks for a 1 to 2 minute video. The rules allow "a video of up to 2 minutes or a link to a working demo". A video between 1:30 and 2:00 satisfies both. Add a live demo link too if the project runs in a browser.

### Demo video rules

| Done | Requirement | From |
|---|---|---|
| [ ] | No longer than 2 minutes | O, R |
| [ ] | Your own filming, editing and graphics | R |
| [ ] | Music, images and other third-party material used with permission | R |
| [ ] | Viewable without login or payment (public or unlisted YouTube or Vimeo works) | R |
| [ ] | Shows Relate running, ideally with the persisted graph | O |

## Organizer's README template (verbatim)

The README "must answer one question directly: how are you using Relate, and why? Relate can run in memory, as a directory, or as a single file, so tell us which mode you chose and why."

```markdown
# Project name
One-line pitch.

## Use case
What problem it solves and which relationships matter.

## How it uses Relate
- Mode: in memory | directory | single file
- Why this mode:
- What the graph models:

## Setup and run
Prerequisites, install steps, and the commands to reach a first result.

## Where the data lives
Path to the persistent store in this repo.
```

A ready-to-fill copy with extra sections that map to the judging criteria is in [templates/project-README.template.md](templates/project-README.template.md).

Choosing the mode: in memory loses everything at exit, so on its own it fails the "persistent store" requirement. A single `.rl` file is the easiest thing for a judge to download and open. A directory store with the JSON codec gives a `graph.json` that can be diffed and read on GitHub. The trade-offs are in [10-relate-technical-primer.md](10-relate-technical-primer.md#storage-modes-and-which-to-pick).

## Adding the required GitHub topic

Organizer's steps:

1. Open your repository on GitHub.
2. Click the gear icon next to **About** on the right side of the repo page.
3. Under **Topics**, type `relate` and press Enter.
4. Optional but recommended: also add `relate-neo4j-hackathon` (the forum post also suggests `relatedb`).
5. Click **Save changes**. The repo should then show up at <https://github.com/topics/relate>.

Same thing from the terminal with the GitHub CLI:

```bash
gh repo edit OWNER/REPO --add-topic relate --add-topic relate-neo4j-hackathon --add-topic relatedb
gh repo view OWNER/REPO --json repositoryTopics --jq '.repositoryTopics[].name'
```

If you already submitted, add the topic before the deadline. You don't need to resubmit on Devpost.

## The three "good to know" warnings from the overview

These three are where entries are most likely to be marked incomplete.

1. Tag your repo. The `relate` topic is required and the repo must be public so Neo4j can verify it.
2. Persist your graph. In-memory data disappears when the app stops, so judges can't inspect it. Include the store in your repo or show it in your demo.
3. Show it running. Entries that are only prompts or AI-generated text, with no running Relate integration, won't be considered.

## Final pre-submit check

Run this from a fresh clone on a machine that has never seen the project:

- [ ] `git clone` the public repo URL that's on the Devpost form (not a fork, not a private mirror).
- [ ] Follow the README word for word. Every command works, with no step missing.
- [ ] The persistent store opens, for example `relate --read-only -d ./path/to/store.rl "MATCH (n) RETURN labels(n), count(*)"`.
- [ ] The repo shows the `relate` topic, and appears at <https://github.com/topics/relate>.
- [ ] The video plays in a private browser window with no login.
- [ ] The Devpost description, README and video all name the same Relate mode and store path.
- [ ] The AI-use and third-party-tools statement is filled in.
