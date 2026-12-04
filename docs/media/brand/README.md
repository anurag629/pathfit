# Relate marks

The Relate logo and mascot are trademarks of Neo4j, Inc. They're used here only to identify Relate, as section 8 of the [hackathon rules](https://relate.devpost.com/rules) allows, and they aren't covered by this repo's MIT license. Pathfit isn't affiliated with or endorsed by Neo4j.

Each file is byte for byte what its source served on 2026-11-25. The rules say the logo and mascot may not be modified, and the [Neo4j brand guidelines](https://neo4j.design/40a8cff71/p/885563-logo) add: no cropping, stretching, recolouring, outlines, gradients, drop shadows or changes to transparency, clear space around the logo, and a background it contrasts with. The guidelines have no Relate files of their own, so these come from Relate's own site and repo (D-062).

| File | Source | SHA-256 |
|---|---|---|
| `relate-header.png` (1500×500) | <https://github.com/relatedb/relate/blob/main/img/relate-header.png> | `df0abb9a7f9b18a0597c5bbb08620cd6115590ff9fa4fc53e4df5893077266bd` |
| `relate-logomark.svg` | <https://relatedb.ai/favicon.svg> | `4483496878270dae3e2981ffa6e7b54b96992221b026bb6ebe61d7d6e9b048d6` |
| `relate-archie-laptop.webp` (640×640) | <https://relatedb.ai/img/11-archie-relate-laptop.webp> | `09cd8fe786c918e20f4aab10f53442f1d1c0bbc74bdc6b0d4f29f5e73362f8a4` |

Only the file names changed. The logomark draws itself navy, or white when the viewer's system is in dark mode.

The app (P08.T12) shows both marks. It serves a byte for byte copy of the mascot from `apps/web/public/brand/`. It draws the logomark inline from this file's two paths, in the same two colors, so that the app's theme switch picks the color instead of the system setting, which the file can't see (`apps/web/src/relate-mark.tsx`). `apps/web/src/brand.test.ts` checks the copy and the paths against the files here.

The videos (P11.T11) show the logomark beside "Built on Relate" on the title card, and the mascot, the logomark and the trademark line on the end card. `video/build.mjs` copies both files byte for byte into each video project at every build and places them with `<img>` at their own proportions, on the light ground the logomark's navy is drawn for. They appear on a cut and hold still until the route line's seam covers the frame: no fade, move, filter or recolor is applied to them.
