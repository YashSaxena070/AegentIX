# Aegentix design

A calm, dark developer console for testing AI agents. Near-black surfaces, hairline borders, one violet
accent for actions, and green / red kept strictly for test results. Everything lives in
`frontend/src/styles.css` (the app) and `frontend/src/pages/landing.css` (the public front page).

## Principles

- **Results are the only loud thing.** Green means passed, red means failed, solid red means a critical
  failure. Nothing else uses those colours, so a glance at a strip of squares tells the story.
- **One accent.** Violet (`--accent`) marks what you can do (primary buttons, focus, active tab, the
  current page) and what is happening now (a running test). Cyan is a secondary tint for tool calls.
- **Motion explains, then stops.** Things animate when their state changes: a test lands, a score counts
  up, a gate closes, a trace plays out. Nothing loops inside the app except "running" indicators.
- **Reduced motion shows the end state.** Every animation ends at the element's normal look, so the
  global `prefers-reduced-motion` rule just switches them off. Components that play a sequence (the
  landing console, the count-up) start finished.

## Tokens

Dark is the default; light swaps the same variables under `prefers-color-scheme: light`. The landing
page always uses the dark values.

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | `#07080a` | `#f6f6f7` | page |
| `--bg-elev` | `#0b0c0f` | `#ffffff` | sidebar |
| `--surface` | `#0f1114` | `#ffffff` | cards, tables |
| `--surface-2` | `#15181c` | `#f3f3f5` | hover, chips, tracks |
| `--sunken` | `#0a0b0d` | `#f0f0f2` | inputs, code, tool rows |
| `--border` / `--border-strong` | white 7% / 13% | ink 8% / 15% | hairlines |
| `--text` / `--text-2` / `--text-3` | `#ededef` / `#a0a0ab` / `#6e6e78` | `#0b0b0f` / `#52525b` / `#71717a` | body, secondary, labels |
| `--accent` | `#7c6cff` | `#6d5cf6` | actions, focus, running |
| `--pass` | `#34d399` | `#059669` | passed |
| `--fail` | `#f87171` | `#dc2626` | failed |
| `--critical` | `#ef4444` | `#dc2626` | critical failure (solid fill) |
| `--warn` | `#fbbf24` | `#d97706` | score 60–79, budget near its limit |
| `--series-1…4` | violet, cyan, amber, pink | deeper versions | chart series only |

Type: **Geist** for text and **Geist Mono** for labels, numbers in traces, tool calls and code. Both are
bundled with the app (`@fontsource-variable/*`), so the strict CSP (`font-src 'self'`) holds.
Small uppercase mono labels (10.5–12px, wide tracking) name things; numbers use tabular figures.

Shape: cards 12px radius with a 1px border and a faint top highlight; buttons 8px; badges and pills fully
round; result squares 7px.

## Components

- **Shell**: a 232px sidebar (brand, nav with icons, today's token meter, user and sign out). Below 900px
  it becomes a sticky top bar with icon-only nav.
- **Score ring** (`ScoreRing` in `ui.tsx`): the run's score inside a gauge that fills as the number counts
  up. While a run is going it shows progress (`3/8 tests run`) in the accent colour instead, because a
  half-finished score swings.
- **Gate pill**: "Ready to ship" (green) or "Not ready to ship" (red) with a soft glow. Ready means a score
  of at least 80 and no critical failures.
- **Strip** (`Strip.tsx`): one square per test. Dashed when not run, a violet shimmer for the test being
  run, then it pops to a check or a cross. Several results landing in one poll pop one after another.
- **Transcript**: user messages are violet bubbles on the right, agent replies grey on the left, tool calls
  are mono rows with a cyan edge that open to show arguments and results.
- **Badges**: severity is a quiet pill with a coloured dot (critical glows); verdicts use the result colours.

## Landing page

Sections, top to bottom: sticky glass nav; hero with the headline and a **live console** replaying the
real ShopBot v1 demo run (tests land, ring counts to 35, gate closes, the critical test's trace plays,
then it fades and loops while on screen); "works with" chips; how it works (four steps on a lit wire);
rules in code then a judge; v1 vs v2 compare; a bento grid of the other features; security; final call.

Every number on the page comes from the built-in demo agent, and the page says so. Security claims match
the code (bcrypt passwords, hashed API keys, encrypted agent credentials, rate-limited logins and
sign-ups, private-network agent URLs refused, strict CSP).
