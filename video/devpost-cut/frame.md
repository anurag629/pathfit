# Pathfit video: design spec

Brand truth for every composition in this project. Every token comes from the app's own design system (`apps/web/src/styles/tokens.css`, approved in P08), so the video and the footage inside it look like one product. Light theme only, because the footage is captured in light.

## Palette

| Role | Hex | From | Use |
|---|---|---|---|
| ground | `#f6f7f4` | `--ground` | the canvas behind every scene |
| surface | `#ffffff` | `--surface` | the window the footage sits in, cards, the caption pill text |
| sunken | `#ecefea` | `--surface-sunken` | the terminal scene's panel, quiet fills |
| rule | `#d3d9d4` | `--rule` | hairlines, the window border |
| ink | `#141d18` | `--ink` | headlines, captions' pill, the terminal ground |
| ink muted | `#525e57` | `--ink-muted` | secondary labels |
| direct (accent) | `#0a7653` | `--line-direct` | the spine route line, the one focal accent per scene |
| direct soft | `#e0f1e8` | `--line-direct-soft` | callout fills |
| implies | `#2353c2` | `--line-implies` | only for an IMPLIES route |
| near miss | `#a85304` | `--line-near` | only for a near miss, always dashed |
| session | `#8b3aa3` | `--line-session` | only for the agent's session: its turn, its sentence |

Colors keep the app's meanings: green is a route that holds, blue an implied one, orange a near miss, purple the agent's session. No other hue appears.

## Type

| Role | Family | Weight | Video size |
|---|---|---|---|
| display | Barlow Semi Condensed | 700 | 72 to 120 px |
| body | Public Sans | 400 and 600 | 30 to 40 px; captions 38 px |
| mono | IBM Plex Mono | 400 and 500 | 24 to 30 px; commands, ids, Cypher |

Fonts are embedded from `assets/fonts/` (@fontsource 5.3.0, OFL 1.1). Numbers use tabular figures.

## Shape and motion

- Corners: 3 px (`--radius-sm`) on windows and pills, never round cards.
- The route line is 6 px (`--route-width`, scaled to 9 px on video); stations are open circles, the terminus a filled square, as in the app's mark.
- Eases: `power3.out` for entrances, `power2.inOut` for camera moves on footage, `none` for line draws that track time. Entrances 0.4 to 0.6 s.
- One direction rule: the route runs left to right, from the builder to the job, so every seam travels rightward.

## Bans

- No gradient text, glows, bokeh, purple-blue gradients, or dark mode.
- No mocked-up UI: every app screen is captured footage. Only the terminal is rebuilt, from real captured output.
- No stock music or sound without a license. No invented numbers: a callout restates what the footage shows.
- Nothing important in the bottom 17%: that band is the captions'.
- Neither failure mode: the slideshow (each beat a fresh card, then frozen) or the screensaver (things drifting for no reason).
