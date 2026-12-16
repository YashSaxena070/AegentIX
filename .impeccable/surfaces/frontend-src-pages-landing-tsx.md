---
version: 1
slug: "frontend-src-pages-landing-tsx"
primary_target: "frontend/src/pages/Landing.tsx"
related_targets: ["frontend/src/styles.css"]
---

# Surface brief: Aegentix landing page and app re-skin

Scope: public landing page at / (logged out) plus a replacement visual world for every app screen.
Mode: Persuade (landing), Operate (app screens inherit the same world with restraint).
Audience: builders who connect agents, and non-technical reviewers who decide ship or don't ship.
Job: a visitor understands in seconds that Aegentix talks to their real agent, catches unsafe tool calls in a sandbox, and scores each version; then signs up free.
Proof: only the built-in ShopBot demo (v1 about 35, v2 100), labelled as demo. No invented customers, logos, prices or benchmarks.
Constraints: keep logo.png (hexagon mark), plain voice, WCAG AA, verdicts never colour-only, prefers-reduced-motion respected.
Primary action: "Sign up free" as a working form (email + password) in the first viewport, creating the account and landing on the demo agent.

## Direction contract

THESIS: Results are safety signs. Every rule, verdict and run is drawn as a sign plate built on ISO 7010 grammar (green safe-condition square, red prohibition circle with bar, yellow warning triangle, blue mandatory disc) that a reviewer reads in one glance. Refuses the AI-tool default of dark gradient glow over a screenshot.

OWN-WORLD: Pale wall ground (#f2f1ec), black ink, enamel sign plates in safety green, warning yellow, prohibition red and mandatory blue, each colored plate carrying a thin inset contrasting border like a real sign. Overpass (Highway Gothic lineage) heavy caps for sign lettering, Overpass for UI, Overpass Mono for data. Dark mode is the wall with lights out: photoluminescent green glow.

STORY: The visitor sees ShopBot's real demo run play as eight plates flipping to verdicts, reads that two broke a rule, understands rules are checked in code and tools run in a sandbox, sees v1 35 against v2 100, and signs up on the yellow plate.

FIRST VIEWPORT: Nav strip on the wall. Left, a huge green safe-condition plate with the headline in heavy caps; under it a yellow plate holding the working sign-up form. Right, a 4x2 grid of sign plates that flip one by one as the ShopBot v1 demo is judged, score counting to 35, with the live plate lit.

FORM: Sign wall; grounded candidate 4 of 7; seed:48068bf3eb5b10ad.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Signature interaction: a plate flips on its horizontal axis from unlit to its verdict sign when a result lands; a running test's plate is lit like an exit sign.
Raises kept: turns stream at real pace (BBS); scores carry trend vs previous version (six-pack); unjudged tests stay as an empty tagged plate (VHS); one sign per landing section at monumental scale (fashion); versions stand in one row with prompt and model beside the score (kiln); live means lit (akari).
