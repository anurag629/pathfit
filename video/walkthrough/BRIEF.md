---
workflow: general-video
flow: companion
storyboard: yes
message: "Every match is a route you can check"
destination: youtube
aspect: 1920x1080
language: en
audience: hackathon judges who want the whole tour
length: 420s
angle: chaptered walkthrough of the running app
---

## Intent

The longer Pathfit video (P11.T09, D-053): about seven minutes, one YouTube chapter per narration line, linked from the README and the Devpost description. It tells the same story as the Devpost cut with room to explain: why similarity misleads, how routes are ranked, near misses and implied skills, the three chat lanes, the agent's own state in the graph, the replay, and how to run it.

It reuses the Devpost cut's design spec (`frame.md`, the app's tokens), its spine (the route line that gains a station per chapter), its voice and its generator (`video/build.mjs`). The author approved the cut's storyboard and asked for everything to be completed.

## Assets

- narration.json: one line per chapter.
- footage/ (gitignored): the cut's chat clips (b2, b3, b4, w-find-work) plus this video's own, from `apps/web/e2e/capture/walkthrough.spec.ts`.
- terminal.json: real command output, from `tools/video/terminal.mjs`.

## Notes

- The same rules as the cut: every app screen is footage, no key on screen, every number spoken is checked, no unlicensed sound, captions in the bottom band.
