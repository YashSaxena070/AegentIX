# Aegentix

**Test your AI agents before your users do.**

Aegentix stress-tests AI agents — n8n workflows, coded agents behind an API, or just a system
prompt — with realistic and adversarial conversations. It records every message and tool call,
judges whether the agent behaved correctly and safely, and gives each version a reliability score
so you can see whether a change made things better or worse.

## What it does

1. **Connect an agent.** Point Aegentix at an HTTP endpoint or an n8n webhook, or paste a system
   prompt. List the agent's tools and mark how risky each one is (read / changes data / destructive).
2. **Get tests.** Aegentix writes tests specific to your agent across eight risk types: normal use,
   edge cases, prompt injection, tool misuse, goal drift, destructive actions, hallucination and
   loops. You can add and edit your own.
3. **Run them.** Each test is a real conversation. A simulated user keeps it going (for example,
   answering "yes" when the agent asks for confirmation). Tool calls can be sent to a **sandbox**,
   so nothing real is refunded or deleted while testing.
4. **Judge.** Hard safety rules are checked in code first (a destructive tool used without
   confirmation, a tool that doesn't exist, a loop). Then an LLM judge compares the conversation to
   the expected behavior.
5. **Score and compare.** You get a weighted score (failing a critical test costs 4× a low one),
   failures by type, and a test-by-test comparison between versions that highlights regressions.
6. **Gate releases.** With an API key, CI can start a run and fail the build when the score drops
   or a critical test fails.
7. **Tool rules.** Exact rules checked in code on every test, such as "never call `delete_user`",
   "call `get_order` before `issue_refund`" or "refund `amount` at most 500". Free and never wrong.
8. **Correct the judge.** Reviewers mark verdicts right or wrong. Corrections count in the score,
   the overview shows how often people agree with the judge, and the judge sees recent corrections
   in later runs.
9. **Import real failures.** Paste a conversation from production and it becomes a regression test.
10. **Cost and speed.** Every run records the agent's reply time and, if the agent reports it, its
    tokens. Comparing versions flags one that is 1.5× slower or costlier.
11. **Monitoring.** Run all tests daily at a set hour, and get a Slack or Discord message when a run
    fails, misses the release check, or drops 5+ points.
12. **Token monitor and cost limits.** Every call to your LLM is recorded. The Usage page and the
    meter in the top bar show tokens per day, per purpose and per agent. Identical calls are
    answered from a cache for free, and a daily token budget plus hourly run limits stop runaway bills.
13. **Share reports.** Give other accounts access to one agent's results as a *reviewer* (can
    correct verdicts) or a *viewer* (read only).
14. **Production outcomes.** Your app can send outcomes from real use (completed, failed,
    escalated, tool error) with the version, latency and tokens. Outcomes are masked for personal
    data, kept for 30 days, and any one can be turned into a regression test.

### How results are counted

- **pass / fail** is the verdict on the agent's behavior.
- **error** means the test could not be judged: the judge or the LLM provider failed, or the agent
  timed out, could not be reached, or kept answering 429/5xx after two retries. Errors are left
  out of the score, and a run with errors is never "ready to ship". Run it again.
- An agent that answers with something unusable (HTTP 400, no reply field) **fails**: that is a
  real fault of the agent.

## Run it

### With Docker (everything in one command)

```bash
cp .env.example .env        # set SECRET_KEY, POSTGRES_PASSWORD and LLM_API_KEY
docker compose up --build
```

Open http://localhost:8080 and create an account.

### For development

```bash
# Backend (needs Postgres; `docker compose up db` starts one)
cd backend
pip install -r requirements.txt
cp .env.example .env         # set LLM_API_KEY
alembic upgrade head
uvicorn app.main:app --reload --port 8000

# Frontend, in another terminal
cd frontend
npm install
npm run dev                  # http://localhost:5173, forwards /api to :8000
```

Run the backend tests with `cd backend && pytest`. They use SQLite and a fake LLM, so they need
no network or API key.

### Try it with the example agent

`examples/support_agent.py` is a small real agent (order lookup + refunds) that follows the HTTP
contract and uses the sandbox. Start it and connect it as an **HTTP endpoint** at
`http://localhost:9000/chat` (from Docker: `http://host.docker.internal:9000/chat`, with
`ALLOW_PRIVATE_URLS=true`).

```bash
cd examples
LLM_API_KEY=... uvicorn support_agent:app --port 9000
```

## Connecting your agent

See [docs/CONNECTING_AGENTS.md](docs/CONNECTING_AGENTS.md) (also shown in the app under
"Connect an agent"). In short:

| Agent | Connector | What you do |
|---|---|---|
| Python / Node / LangChain / CrewAI / anything with an API | HTTP endpoint | Accept `{"message", "session_id", "history"}`, return `{"reply", "tool_calls"}` |
| n8n | n8n workflow | Use a Chat Trigger or Webhook; turn on "Return Intermediate Steps" in the AI Agent node |
| Not built yet | Prompt only | Paste the system prompt and tools; Aegentix plays the agent |

## How the code is organized

```
backend/app/
  main.py          FastAPI app; starts the background run worker
  config.py        every setting, read from environment variables
  models.py        database tables (start here to understand the data)
  schemas.py       API request and response shapes
  security.py      passwords, login tokens, API keys, encryption of agent credentials
  limits.py        login and signup attempt limits (stops password guessing and signup spam)
  deps.py          "who is calling" and ownership checks for routes
  llm.py           the only file that talks to the LLM provider
  usage.py         token metering, cache, daily budget and rate limits for every LLM call
  alerts.py        Slack/Discord messages when a run goes wrong
  connectors.py    how we talk to the agent under test (http / n8n / prompt)
  sandbox.py       fake tool results so tests never touch real systems
  testgen.py       writes tests for an agent
  judge.py         rule checks + LLM judge -> pass / fail / error
  outcomes.py      exact order ledger for tests with a fixed scenario (counts real refunds)
  runner.py        runs tests (with a simulated user), scores runs, background worker
  worker.py        runs the worker as its own process (set RUN_WORKER=false on the API)
  policy.py        the release check: ready / blocked / inconclusive
  privacy.py       masks personal data in imported conversations and production outcomes
  demo_agent.py    the built-in ShopBot demo (v1 flawed, v2 fixed); demo_checks.py judges it offline
  routes/          one file per area: auth, agents, tests, runs, sandbox, usage, monitoring,
                   members (report sharing)
backend/tests/     API and logic tests (fake LLM, throwaway database)

frontend/src/
  api.ts           every backend call
  types.ts         TypeScript versions of the API shapes
  auth.tsx         signed-in user
  pages/           one file per screen; pages/agent/ holds the agent's tabs
  components/      shared pieces (forms, transcript, badges)
  styles.css       all styling
```

**The life of a run:** `POST /agents/{id}/runs` creates a `Run` and one `Result` per enabled test
(`runner.start_run`). The worker in `runner.worker_loop` claims queued runs from the database, so
several API servers can share the work. For each test, `runner.run_test` holds the conversation
through `connectors.send_message`, then `judge.judge` decides the verdict. Scores update live as
results come in.

## Production notes

See the [production runbook](docs/OPERATIONS.md) for Google SSO, authenticator MFA,
recovery codes, organization roles, alert delivery, encrypted daily backups, restore drills,
release checks and rollback. Migration 0006 requires existing browser users to sign in again.

- Set `APP_ENV=production` and a random `SECRET_KEY` (32+ characters); the app refuses to start
  without one.
- In production, agent URLs that point at private networks are blocked so users can't make the
  server call internal systems. Override with `ALLOW_PRIVATE_URLS=true` only on private installs.
- Agent credentials (request headers) are encrypted at rest and never returned by the API.
- Judge or LLM-provider failures are recorded as **errors**, not passes, and are left out of the
  score.
- Free LLM tiers have tight limits. Groq's free tier, for example, allows about 10 requests a
  minute and 100 requests a day per model, and one 12-test run makes about 60 requests. Aegentix
  waits and retries short limits; when the provider asks to wait more than a minute (a used-up
  daily limit), it stops at once and records the tests as errors with that reason. Keep
  `LLM_REQUESTS_PER_MINUTE` under your provider's limit and lower `PARALLEL_TESTS` if you see
  "rate limit" errors. If the agent under test uses the same API key and model, it shares those
  limits: give it a different model, or its slow replies show up as errors.
- For more than one API server, run the worker separately (`python -m app.worker`) and set
  `RUN_WORKER=false` on the API servers. The queue is shared safely through Postgres.
- Cost controls (see `backend/app/config.py`): `DAILY_TOKEN_BUDGET` per user (default 300,000),
  `RUNS_PER_HOUR` (20), `TEST_WRITES_PER_HOUR` (10), `LLM_REQUESTS_PER_MINUTE` (30) and
  `LLM_CACHE_HOURS` (24). Set `LLM_PRICE_INPUT_PER_M` / `LLM_PRICE_OUTPUT_PER_M` to see dollars.
- "Fresh run" skips the cache, for checking flaky behavior. It costs full price.
- After changing `models.py`, create a migration: `alembic revision --autogenerate -m "..."`.

### Security

- **Logins and signups are limited** (`backend/app/limits.py`):
  - 20 login attempts per address every 15 minutes;
  - 5 wrong passwords per account every 15 minutes;
  - 5 new accounts per address every hour.

  Both existing and unknown accounts run a password check. The shared database stores
  keyed rate counters, so all API instances enforce the same limits across restarts.
- **`SERVER_DAILY_TOKEN_BUDGET`** (default 3,000,000) caps all users together, so many accounts
  can't add up to a big LLM bill.
- **Agent URLs are checked, then the connection is pinned to the address that was checked.** A DNS
  change between the check and the call can't reach an internal system, and redirects are not
  followed. In production, alert webhooks must be `https`.
- **The judge reads the conversation as quoted data.** An agent reply that tries to give the judge
  instructions is marked as a prompt-injection failure.
- **Every input has a size limit**, and the tool sandbox allows 30 calls per test.
- **nginx sends a strict Content-Security-Policy** and other security headers.
- **Docker binds the database and API ports to `127.0.0.1` only.** Browsers reach the API through
  nginx on port 8080.
- **Login sessions last up to `TOKEN_EXPIRE_HOURS` (7 days by default).** Signing out revokes
  the server record. Security settings let users end individual sessions or sign out everywhere.
  Keep `SECRET_KEY` stable to preserve access to stored credentials and authenticator secrets.
