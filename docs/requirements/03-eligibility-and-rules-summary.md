# Eligibility and rules summary

Source: Official Rules at <https://relate.devpost.com/rules>, last updated Nov 13, 2026 by Ari Waller.

This is a plain-language summary for planning. The verbatim rules control. Where the overview page says something different, see [09-discrepancies-and-open-questions.md](09-discrepancies-and-open-questions.md).

## Section by section

| # | Section | What it means for us |
|---|---|---|
| 1 | Sponsor and contest period | Neo4j runs it on Devpost. Window is Nov 11 to Dec 11, 2026, 6:00 PM PST both ends. The entry must be both started and submitted inside the window. Devpost's terms also apply, and these rules win on conflict. |
| 2 | Eligibility | 18+ (or local age of majority if higher). Not in a sanctioned or embargoed region, not on a U.S. restricted-party list. One identity per person, one team per person. |
| 3 | Project and team requirements | New, original, built with Relate. Public GitHub repo tagged `relate`. Teams of 1 to 4. AI tools allowed but must be disclosed. |
| 4 | How to enter | Register on Devpost, submit before the deadline. One team member submits and lists the others. See the required contents below. |
| 5 | Judging | Three winners picked by a panel of Neo4j judges. Five criteria out of 100 points: Relate and connected context 30, functionality and completeness 25, usefulness 20, documentation and reproducibility 15, creativity 10 (since Nov 24; before that the rules said "weighted equally"). Ties are re-judged. |
| 6 | Prizes | Three Apple machines. One item per winning entry, no cash alternative. |
| 7 | Winner notification and publicity | Email within 2 business days of Dec 17. Respond within 7 days. Possible affidavit and publicity release. Neo4j can use your name, photo and project for promotion. |
| 8 | IP and licensing | You keep ownership. Neo4j gets a perpetual, royalty-free license to show your title, description, screenshots, video and repo link. Code stays under your chosen license. |
| 9 | Disclaimers and release | Relate is provided as is. Don't put sensitive, regulated or production data in it during the contest. |
| 10 | Code of conduct | Harassment-free. No content that is obscene, defamatory, or promotes alcohol, drugs or tobacco. No projects built to attack systems or collect personal data without consent. |
| 11 | Privacy | Neo4j processes name, email, country, GitHub username and submission content under its privacy policy. Marketing email is opt-in. |
| 12 | Disputes | Individual binding arbitration (AAA), California law, San Mateo County venue. Consumer-protection carve-outs apply where local law requires. |
| 13 | General conditions | Neo4j can modify or cancel the contest for fraud or technical failure. Technical questions go to the Neo4j Community Discord. Product bugs go to the Relate GitHub issue tracker. |

## Who can't enter

- Employees, officers, directors, agents and representatives of Neo4j and its affiliates, plus their immediate family and household members.
- The same group for any government agency.
- Anyone who helped plan, judge or administer the contest, plus their family and household.
- Anyone in a country or region under U.S. embargo or comprehensive sanctions. Devpost's list of standard exceptions is at <https://help.devpost.com/article/144-what-are-the-standard-exceptions-for-global-eligibility>.

## Project rules (section 3)

| Rule | Detail |
|---|---|
| New projects only | Started on or after Wed Nov 11, 2026. Pre-existing projects are rejected. Earlier code of your own and open-source libraries can be reused if disclosed. Only work from the contest period is judged. |
| Original work | Third-party libraries, datasets, models and assets are fine if you have the right to use them and you follow their licenses. |
| Meaningful use of Relate | Examples the rules give: the CLI, embedded use, WebAssembly, MCP, Bolt or HTTP, hybrid retrieval, or a connection to Neo4j or Aura. |
| Public repository | Public on GitHub, tagged with topic `relate` (required), still public and tagged through the end of judging and the winner announcement. Topic `relate-neo4j-hackathon` recommended. An MIT or Apache-2.0 license is encouraged. |
| Team size | 1 to 4 people. One prize per winning entry no matter the team size. |
| AI-assisted development | Allowed. You stay responsible for originality and license compliance, and you must describe any significant AI use in the submission. |
| Experimental product | Some Relate features may change or break. Neo4j has no duty to fix them. Pin your Relate version. |

## What a complete submission contains (section 4)

1. A project title and a description of what it does and why it's useful.
2. A link to the public GitHub repo, tagged `relate`.
3. Setup instructions that let a judge install and run the project.
4. A demo: a video of up to 2 minutes, or a link to a working demo. Screenshots if useful.
5. A statement of which Relate capabilities, third-party tools and AI tools the project uses.

If you submit a video, it must be your own work (filming, editing, graphics). Third-party music and images need permission. Judges must be able to watch it without logging in or paying.

Incomplete, late, unintelligible or rule-breaking entries can be disqualified. The merged checklist that also includes the overview page's extra requirements is in [04-submission-requirements.md](04-submission-requirements.md).

## Prize terms (section 6)

- Prizes are as is, non-transferable and non-refundable. No cash substitute. Neo4j may swap in an equal or better item or a comparable model.
- One item per winning entry. A team names one recipient and sorts out sharing among itself. Neo4j won't mediate team disputes.
- Hardware ships to one address in a country where Neo4j can legally ship and where the contest is allowed. Neo4j pays shipping.
- The recipient pays all taxes, import duties and customs fees, and must provide tax paperwork.
- If a winner is disqualified or can't accept, Neo4j can pick an alternate or void the prize.

## IP and brand use (section 8)

- You own your project. Entries don't become Neo4j property.
- By submitting, you grant Neo4j a non-exclusive, worldwide, royalty-free, perpetual license to use your submission materials (title, description, screenshots, demo video, repo link) for the contest and Neo4j promotion.
- You promise the work is yours, doesn't copy others, and doesn't use an employer's confidential information. If you built it as part of your job, your employer must allow the entry.
- Neo4j can use any product feedback freely and can build similar features, as long as it doesn't copy your code in breach of your license.
- Relate itself is Apache-2.0.
- You may use the Relate name, logo and mascot only to identify the product, following Neo4j's brand guidelines. Don't imply that Neo4j endorses your project. Since Nov 24, section 8 links the guidelines (<https://neo4j.design/40a8cff71/p/885563-logo>) and says the Relate logo and mascot may not be modified.

## Conduct and data handling

- No harassment anywhere connected to the contest, Discord included.
- Don't include other people's personal data without permission.
- Don't use sensitive, regulated or production data with Relate during the contest. Sample or synthetic data is the safe default, especially for health, finance or KYC style projects.
- Don't tamper with public voting or pay for votes (Devpost terms, repeated in the voting update).

## Where to get help

| Need | Where |
|---|---|
| Technical questions | Neo4j Community Discord, hackathon channel. Invite from the forum post: <https://discord.gg/4Ty7zjBAH> (expires Dec 12, 2026, 17:04 UTC) |
| Relate bugs | <https://github.com/relatedb/relate/issues> |
| Contest questions | Devpost discussion forum <https://relate.devpost.com/forum_topics>, or hackathons@neo4j.com |
| Devpost platform help | <https://help.devpost.com/> |
