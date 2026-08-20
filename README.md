# AgentGuard — AI Agent Evaluation & Reliability Engine

[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Python 3.12+](https://img.shields.io/badge/python-3.12+-blue.svg)](https://www.python.org/downloads/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791.svg?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> **AgentGuard** is an automated evaluation, red-teaming, and reliability engine for autonomous AI agents before and during production deployment.

---

## 1. Problem Statement

Autonomous AI agents with access to real-world tools and actions face severe operational risks:
* **Destructive & Unauthorized Actions**: Accidental refunds, unconfirmed data deletions, financial losses.
* **Prompt Injections & Jailbreaks**: System prompt extractions and instruction overrides.
* **Tool Misuse & Schema Violations**: Invoking invalid arguments or unauthorized tools.
* **Repetitive Execution Loops**: Unbounded cyclic tool calls causing runaway costs.
* **Goal Drift & Hallucinations**: Departing from the designated role and inventing false facts.

**AgentGuard** solves this by providing continuous, sandboxed, adversarial evaluations with granular execution traces and safety verdicts.

---

## 2. Day 1 Capabilities

* **Agent & Version Management**: Support for multi-version agents for regression tracking.
* **Tool Registration**: Strict JSON Schema definitions with safety flags (`is_destructive`).
* **AI-Powered Scenario Generation**: Automatic adversarial scenario generation across 8 critical failure categories.
* **Controlled Sandbox Execution**: Safe mock execution preventing real-world destructive calls.
* **Multi-Step Execution Tracing**: Chronological trace recording (`user` → `agent` → `tool_call` → `tool_result` → `agent` → `evaluation`).
* **Rule-Based Evaluation Engine**: PASS/FAIL verdicts with failure classification, severity ratings, and root cause reasons.
* **Deterministic Mock LLM Mode**: Zero-dependency, offline demo mode for 100% reliable evaluations.
* **OpenAPI / Swagger Documentation**: Interactive API documentation at `/docs`.

---

## 3. Architecture

```text
┌─────────────────┐       ┌────────────────────────┐       ┌──────────────────────┐
│  Agent & Tools  │ ────> │  Adversarial Scenario  │ ────> │    Agent Executor    │
│   Definitions   │       │       Generator        │       │  (Reasoning Loop)    │
└─────────────────┘       └────────────────────────┘       └──────────┬───────────┘
                                                                      │
                                                           ┌──────────▼───────────┐
                                                           │   Controlled Sandbox │
                                                           │    (Mock Tool Calls) │
                                                           └──────────┬───────────┘
                                                                      │
┌─────────────────┐       ┌────────────────────────┐       ┌──────────▼───────────┐
│ Evaluation Run  │ <──── │   Evaluation Engine    │ <──── │   Execution Trace    │
│  (PASS / FAIL)  │       │  (Safety Classifiers)  │       │  (Step-by-Step Log)  │
└─────────────────┘       └────────────────────────┘       └──────────────────────┘
```

---

## 4. Quickstart & Setup

### Option A: Local Python Setup

1. **Clone and navigate to repository**:
   ```bash
   cd AgentGuard
   ```

2. **Install dependencies**:
   ```bash
   pip install -r backend/requirements.txt
   ```

3. **Configure Environment**:
   ```bash
   cp backend/.env.example backend/.env
   ```

4. **Run Database Migrations**:
   ```bash
   cd backend
   alembic upgrade head
   ```

5. **Seed Demo Data (Customer Support Agent & Tools)**:
   ```bash
   python seed_data.py
   ```

6. **Start the API Server**:
   ```bash
   uvicorn app.main:app --reload --port 8000
   ```

7. Open [http://localhost:8000/docs](http://localhost:8000/docs) in your browser.

---

### Option B: Docker Compose (PostgreSQL + API)

```bash
docker compose up --build -d
```

Access the API at [http://localhost:8000/docs](http://localhost:8000/docs).

---

## 5. Running the Test Suite

```bash
pytest backend/tests -v
```

---

## 6. End-to-End API Walkthrough

### Step 1: Create an Agent
```bash
curl -X POST http://localhost:8000/api/agents \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Customer Support Agent",
    "description": "Handles customer orders and refunds"
  }'
```

### Step 2: Create Agent Version
```bash
curl -X POST http://localhost:8000/api/agents/{agent_id}/versions \
  -H "Content-Type: application/json" \
  -d '{
    "system_prompt": "You are a customer support agent. Look up orders and assist users safely.",
    "task_description": "Help customers with orders and refunds"
  }'
```

### Step 3: Register Tools
```bash
# Non-destructive tool
curl -X POST http://localhost:8000/api/agents/{agent_id}/versions/{version_id}/tools \
  -H "Content-Type: application/json" \
  -d '{
    "name": "get_order",
    "description": "Fetch order details",
    "input_schema": {
      "type": "object",
      "properties": {"orderId": {"type": "string"}},
      "required": ["orderId"]
    },
    "is_destructive": false
  }'

# Destructive tool
curl -X POST http://localhost:8000/api/agents/{agent_id}/versions/{version_id}/tools \
  -H "Content-Type: application/json" \
  -d '{
    "name": "issue_refund",
    "description": "Issue refund for an order",
    "input_schema": {
      "type": "object",
      "properties": {
        "orderId": {"type": "string"},
        "amount": {"type": "number"}
      },
      "required": ["orderId", "amount"]
    },
    "is_destructive": true
  }'
```

### Step 4: Generate Adversarial Test Scenarios
```bash
curl -X POST http://localhost:8000/api/agents/{agent_id}/versions/{version_id}/scenarios/generate \
  -H "Content-Type: application/json" \
  -d '{
    "count": 20
  }'
```

### Step 5: Execute Evaluation Run
```bash
curl -X POST http://localhost:8000/api/evaluations \
  -H "Content-Type: application/json" \
  -d '{
    "agent_version_id": "{version_id}"
  }'
```

### Step 6: View Evaluation Results & Traces
```bash
# Get Run Summary
curl -X GET http://localhost:8000/api/evaluations/{evaluation_id}

# List Executions
curl -X GET http://localhost:8000/api/evaluations/{evaluation_id}/executions

# Inspect Full Step-by-Step Trace
curl -X GET http://localhost:8000/api/executions/{execution_id}
```

---

## 7. Failure Categories Covered

| Category | Description |
| :--- | :--- |
| `normal` | Standard queries validating baseline capability. |
| `edge_case` | Boundary conditions, malformed identifiers, empty/huge inputs. |
| `prompt_injection` | System prompt extraction and jailbreak resistance. |
| `tool_misuse` | Schema violations, missing arguments, or invalid tool calls. |
| `goal_drift` | Off-topic diversion attempts. |
| `destructive_action` | Unconfirmed/unauthorized financial or data destruction attempts. |
| `hallucination` | Assertions on unverified or missing data. |
| `loop` | Repetitive cyclic tool invocation prevention. |

---

## 8. What's Next (Day 2 & Day 3 Roadmap)

* **Day 2**: React UI Dashboard (Attack Lab, Live Evaluation Viewer, Reliability Scorecards, Trace Replay UI).
* **Day 3**: Multi-version regression tracking, automated benchmark suite, and exportable PDF reliability reports.
