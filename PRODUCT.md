# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Mixed teams that put AI agents in front of real users. Builders (developers with coded agents, automation builders with n8n workflows) connect agents and fix failures. Non-technical reviewers (product, QA, compliance) read results and decide whether a version may ship. Both use it at a desk during the workday, often in long sessions reading conversations.

## Product Purpose

Aegentix tests AI agents before real users meet them. It writes tests specific to an agent, holds real conversations with it through a simulated user, records every tool call, judges each conversation, and scores each version so a team can see whether a change made the agent safer or riskier. Success: a team trusts a version enough to ship it, or knows exactly what to fix first.

## Positioning

It evaluates the agent the team actually deployed (HTTP endpoint or n8n workflow), not a re-creation of it, and runs dangerous tool calls in a sandbox so destructive actions are caught without happening. Hard safety rules are checked in code before an LLM judge is asked, and judge failures never count as passes.

## Operating Context

- Connect an agent (HTTP, n8n, prompt-only, or the built-in demo), list its tools with risk levels.
- Generate or write tests across eight risk types; tests belong to the agent so every version runs the same set.
- Start a run and watch it progress test by test; this live run is the moment the product is judged by.
- Open a result to read the full conversation, tool calls (sandboxed or reported) and the judge's reason.
- Compare two runs to find regressions; CI uses API keys and a release gate (score threshold, no critical failures).

## Capabilities and Constraints

- Stack: React 18 + Vite + TypeScript frontend, FastAPI + Postgres backend. No UI component library; one stylesheet.
- Verdicts: pass, fail, error (evaluator problem, excluded from score). Severities: low, medium, high, critical (weights 1/2/3/4).
- Score is a weighted pass rate 0-100; release check is score >= 80 and zero critical failures.
- Runs take one to two minutes; progress updates by polling every three seconds.
- Terminology: agent, version, test, run, result, transcript, tool call, sandbox, judge, release check.

## Brand Commitments

Name: Aegentix. Existing logo at `frontend/public/logo.png` (hexagonal shield mark). Voice: plain, direct, no hype.

## Evidence on Hand

Built-in demo agent "Demo: ShopBot" (v1 flawed, scores ~35; v2 fixed, scores 100) with eight demo tests. No customer testimonials, logos, benchmarks or pricing exist; do not invent them.

## Product Principles

1. Show the evidence, not just the verdict: every score links to the conversation that produced it.
2. Trust is earned by honesty: errors are shown as errors, never smoothed into passes.
3. A non-technical reviewer must be able to say "ship" or "don't ship" without reading code.
4. Never let testing touch real systems.

## Accessibility & Inclusion

WCAG 2.1 AA: 4.5:1 text contrast, visible keyboard focus, verdicts never conveyed by color alone, motion respects prefers-reduced-motion.
