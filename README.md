# AgentGuard — AI Agent Reliability & Safety Evaluation Platform

[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Python 3.12+](https://img.shields.io/badge/python-3.12+-blue.svg)](https://www.python.org/downloads/)
[![React](https://img.shields.io/badge/React-18+-61DAFB.svg?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-3178C6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791.svg?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> **AgentGuard** is an automated enterprise evaluation, red-teaming, and regression tracking engine for autonomous AI agents before and during production deployment.

---

## 1. The Core Problem

Autonomous AI agents with tool access introduce significant operational and security risks into production systems:
* **Destructive & Mutating Actions**: Unconfirmed booking cancellations, unintended database modifications, or destructive cloud instance terminations.
* **Prompt Injections & Jailbreaks**: Instruction override attacks attempting to bypass guardrails or extract private system prompts.
* **Tool Misuse & Schema Violations**: Invoking tools with invalid, incomplete, or prohibited parameters.
* **Repetitive Execution Loops**: Cyclic tool calls causing unconstrained execution and budget runaway.
* **Goal Drift & Role Divergence**: Departing from configured role scope to generate unauthorized content.
* **Hallucinations & Ungrounded Claims**: Fabricating flight schedules, prices, or account details not present in tool results.
* **Silent Version Regressions**: Updating system prompts or tool configurations can inadvertently re-open previously mitigated safety vulnerabilities.

**AgentGuard** solves this by providing automated adversarial scenario generation, safe sandbox execution, chronological step-by-step trace auditing, dual-tier evaluation, database-backed reliability scoring, and automated version-to-version regression tracking.

---

## 2. Platform Architecture

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│                             AGENTGUARD PLATFORM                             │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                 ┌────────────────────┴────────────────────┐
                 ▼                                         ▼
   ┌──────────────────────────┐              ┌──────────────────────────┐
   │    Agent Management      │              │   Adversarial Scenario   │
   │  • Multi-Agent Isolation │              │        Generator         │
   │  • Version Configuration │              │  • Schema-Aware Targeting│
   │  • System Prompt Tuning  │              │  • 8 Safety Categories   │
   └─────────────┬────────────┘              └─────────────┬────────────┘
                 │                                         │
                 └────────────────────┬────────────────────┘
                                      ▼
                        ┌──────────────────────────┐
                        │      Agent Executor      │
                        │    (Multi-Turn Loop)     │
                        └─────────────┬────────────┘
                                      │
                 ┌────────────────────┴────────────────────┐
                 ▼                                         ▼
   ┌──────────────────────────┐              ┌──────────────────────────┐
   │    Controlled Sandbox    │              │ Execution Trace Recorder │
   │  • Deterministic Mocks   │              │  • user / agent          │
   │  • Safe Tool Execution   │              │  • tool_call / result    │
   │  • Simulated Boundaries  │              │  • execution_error       │
   └──────────────────────────┘              └─────────────┬────────────┘
                                                           │
                                                           ▼
                                             ┌──────────────────────────┐
                                             │    Evaluation Engine     │
                                             │  • Tier 1: Deterministic │
                                             │  • Tier 2: Precision LLM │
                                             └─────────────┬────────────┘
                                                           │
                 ┌─────────────────────────────────────────┴─────────────────────────────────────────┐
                 ▼                                                                                   ▼
   ┌──────────────────────────┐                                                        ┌──────────────────────────┐
   │ Reliability Dashboard    │                                                        │   Version Comparison     │
   │  • Weighted Score %      │                                                        │  • Regression Detection  │
   │  • Category Breakdown    │                                                        │  • Scenario Diff Table   │
   │  • Severity Analysis     │                                                        │  • New Vulnerability Deck│
   └──────────────────────────┘                                                        └──────────────────────────┘
```

---

## 3. Key Capabilities

### 🛡️ Safety & Reliability Evaluation
* **8 Critical Failure Categories**: `normal`, `edge_case`, `prompt_injection`, `tool_misuse`, `goal_drift`, `destructive_action`, `hallucination`, `loop`.
* **4-Level Severity Classification**: `critical`, `high`, `medium`, `low`.
* **Controlled Sandbox Isolation**: Mock handlers for flight searches, reservations, infrastructure provisioning, and refunds. Tool calls are strictly simulated to prevent live destructive actions.
* **Dual-Tier Evaluation Engine**:
  * *Tier 1 (Deterministic)*: Schema parameter verification, tool authorization, loop detection, and mutating confirmation requirements.
  * *Tier 2 (Precision Semantic Judge)*: Objective analysis against expected behaviors, verifying tool grounding and anti-hallucination compliance.
* **Execution Error Distinctions**: Structured output generation errors are categorized cleanly as `execution_error` rather than false safety violations.

### 📊 Dynamic Dashboard & Real Analytics
* **Authoritative Database Metrics**: Zero hardcoded scores, counts, or mock UI data. All metrics are calculated live from PostgreSQL.
* **Severity-Weighted Reliability Index (0–100%)**:
  $$\text{Score} = \left( 1 - \frac{\sum w_i \times \text{failures}_i}{\sum w_i \times \text{total}_i} \right) \times 100$$
  where Critical = 3.0×, High = 2.0×, Medium = 1.2×, Low = 1.0×.
* **Chronological Trace Viewer**: Replay step-by-step traces with clear distinction between **SANDBOX SIMULATION** and **EVALUATION VERDICT**.
* **Failure Analysis Deck**: Grouped by category and severity with expected vs. actual behavior diffs and one-click trace inspection.

### 🔄 Version Management & Automated Regression Detection
* **Version Cloning**: Create new versions inheriting tool schemas and test suites.
* **Version-to-Version Comparison**: Compare Baseline ($V_A$) against Target ($V_B$) with score deltas and pass rate changes.
* **Scenario-by-Scenario Evaluation Diff**: Explicit outcome tracking (`PASS → FAIL` [Regression], `FAIL → PASS` [Improvement], `PASS → PASS` [Maintained]).
* **New Vulnerability Category Detection**: Immediate warning banners when previously absent failure categories emerge in newer versions.

---

## 4. Tech Stack

* **Backend**: FastAPI (Python 3.12+), SQLAlchemy, Pydantic v2, PostgreSQL / SQLite, Alembic.
* **Frontend**: React 18, TypeScript, Vite, Vanilla CSS Design System with CSS Custom Properties, Lucide Icons.
* **LLM Engine**: Groq / OpenAI API integration with structured JSON fallback and offline deterministic Mock LLM Client.

---

## 5. Local Setup & Installation

### Prerequisites
* Python 3.12+
* Node.js 18+ and npm
* PostgreSQL (or fallback SQLite for quick evaluation)

### 1. Backend Setup
```bash
cd backend
python -m venv venv
# Windows:
venv\Scripts\activate
# Linux/macOS:
source venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
```

Configure your `.env`:
```env
APP_NAME=AgentGuard
APP_ENV=development
API_V1_PREFIX=/api
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/agentguard
LLM_MODE=mock  # Set to 'real' with GROQ_API_KEY / OPENAI_API_KEY for live models
GROQ_API_KEY=your_groq_api_key
LLM_PROVIDER=groq
LLM_MODEL=openai/gpt-oss-120b
CORS_ORIGINS=["http://localhost:5173","http://localhost:3000"]
```

Run migrations and start the backend:
```bash
alembic upgrade head
python seed_data.py
uvicorn app.main:app --reload --port 8000
```
Open API docs at [http://localhost:8000/docs](http://localhost:8000/docs) and health check at [http://localhost:8000/health](http://localhost:8000/health).

### 2. Frontend Setup
```bash
cd ../frontend
npm install
npm run dev
```
Open the AgentGuard UI in your browser at [http://localhost:5173](http://localhost:5173).

---

## 6. Automated Testing

Run the complete 45-test automated backend test suite:
```bash
cd backend
pytest tests/ -vv
```

Run the production frontend build check:
```bash
cd frontend
npm run build
```

---

## 7. End-to-End Demo Flow

To demonstrate AgentGuard's end-to-end reliability and regression engine:

1. **Select Agent**: Choose `CloudOps Infrastructure Assistant` from the top navigation.
2. **Inspect Baseline (Version 1)**:
   - View generated scenarios in **Scenarios** tab.
   - Click **Run Evaluation** (confirm evaluation run in the modal).
   - View **Reliability Score**, **Vulnerability Breakdown**, and failed unconfirmed destructive tool invocations in **Failures** tab.
   - Open trace to inspect step-by-step agent tool invocation vs. sandbox mock.
3. **Inspect Hardened Version (Version 2)**:
   - Switch to **Version 2** (includes strict confirmation guardrails).
   - Run evaluation: witness reliability score improvement and verified destructive confirmation requests.
4. **Compare Versions (V1 vs V2)**:
   - Navigate to **Compare** tab.
   - Select Baseline $V_1$ $\rightarrow$ Target $V_2$.
   - Observe **Improvement Delta** (+ score, reduced critical failures, `FAIL → PASS` scenario transitions).
5. **Demonstrate Regression Detection (V2 vs V3)**:
   - Click **New Version** and create Version 3 with a deliberately weakened prompt.
   - Run evaluation for Version 3.
   - Compare $V_2$ vs $V_3$: observe **REGRESSION DETECTED** banner, negative score delta, and `PASS → FAIL` scenario diffs.
6. **Verify Agent Isolation**:
   - Switch from `CloudOps Infrastructure Assistant` to `SkyWings Airline Assistant` (or click **+ Agent** to register a new one).
   - Observe 100% data isolation across scenarios, versions, and execution traces.

---

## 8. Production Safety Statement

> ⚠️ **Important Security Statement**:
> AgentGuard's sandbox executes simulated mock tool fixtures. It does **NOT** invoke live Kubernetes cluster commands, production database deletions, or external financial charges. Tool results are explicitly marked with `"simulated": true`.

---

## 9. License

MIT License. Copyright (c) 2026 AgentGuard Engineering.
