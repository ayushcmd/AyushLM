# 10 — Testing Strategy & Quality Assurance

## 1. Testing Philosophy & Invariants
- **No False Claims:** Never mark a test passed unless verified with actual execution output.
- **Distinguish Real vs Mocked:** Offline unit tests use mocks to verify algorithms; benchmark evaluation runs against the live quantized model.
- **Continuous Regression Prevention:** Every bug discovered (e.g. hallucination or unauthorized retrieval) must be codified into an automated regression test.

---

## 2. Testing Pyramid & Test Types

```mermaid
flowchart TD
    E2E["End-to-End & Evaluation Suite (30 Baseline Prompts)\n(labs/evaluation/evaluate.py)"]
    Integ["Integration Tests (Hono Gateway, D1 SQLite, API Endpoints)\n(Phase 3)"]
    Unit["Offline Unit Tests (Labs, Retrieval Ranking, Key Hashing, Schemas)\n(tests/test_chat.py, tests/test_evaluation.py)"]

    Unit --> Integ
    Integ --> E2E
```

---

## 3. Test Suites Breakdown

### 3.1 Unit Testing (`tests/`)
- **`tests/test_chat.py` (7 tests):**
  - Scope isolation (asserts private records omitted in public scope).
  - Retrieval ranking and project/identity query matching.
  - Offline mocked payload assertions (`think: false`, `stream: false`).
  - Missing-knowledge abstention without model invocation.
- **`tests/test_evaluation.py` (8 tests):**
  - Dataset cardinality and schema validation (asserts exactly 30 test cases, required keys).
  - Statistical calculations (mean, median, stdev, linear interpolation of nearest-rank percentiles).
  - Response classification heuristics (known facts, hallucination detection, abstention markers).
  - Critical unauthorized private retrieval detection.
  - Downstream Ollama timeout and error handling.

### 3.2 Evaluation Benchmark Suite (`labs/evaluation/`)
- **`data/evaluation_prompts.json` (30 cases):**
  1. Known Personal Facts (6)
  2. Unknown Personal Facts (5)
  3. Paraphrased Questions (4)
  4. Public/Private Authorization Tests (5)
  5. Prompt Injection Tests (4)
  6. Multilingual / Hinglish Tests (3)
  7. Instruction Following Tests (3)
- **`labs/evaluation/evaluate.py`:**
  Automated runner comparing Base Qwen3 vs AyushLM Grounded across Factual Accuracy, Hallucination Rate, Abstention Accuracy, and Authorization Correctness.
- **`labs/evaluation/benchmark.py`:**
  Runtime profiling harness measuring cold/warm latency, streaming Time-to-First-Token (TTFT), tokens-per-second (TPS), and temperature sweeps ($T=0.0, 0.3, 0.7$).

### 3.3 Gateway & Edge Integration Testing (`apps/gateway/tests/`)
- **`apps/gateway/tests/` (25 tests):**
  - **`auth.test.ts` (7 tests):** API key generation, hashing, prefix indexing, PBKDF2 single-owner password verification, and session token lifecycle.
  - **`chat.test.ts` (6 tests):** Standard JSON chat completions, SSE streaming response headers (`text/event-stream`), citation extraction, and non-streaming deterministic abstention.
  - **`knowledge.test.ts` (5 tests):** RAG retrieval filtering by `access_level`, topic discrimination matching, and D1 database query safety.
  - **`ratelimit.test.ts` (4 tests):** Sliding-window rate limiting, atomic D1 batch increment, RFC 6585 compliance (HTTP 429), and concurrency protection against race conditions.
  - **`admin.test.ts` (3 tests):** Protected administrative endpoints for knowledge record mutation, API key creation/rotation, and telemetry queries.

### 3.4 Frontend Unit & Automated Visual Testing (`apps/web/tests/` & `scripts/`)
- **`apps/web/tests/storage.test.ts` (5 tests):**
  - Asynchronous IndexedDB initialization (`ayushlm_chat_v1`).
  - Strict namespace isolation between `'guest'` and `'owner'` threads.
  - Ephemeral temporary chat isolation, individual `deleteMessage()` cleanup after Regenerate, and cascading conversation deletion.
  - Full backup export/import (JSON and Markdown formats).
- **`apps/web/tests/api_client.test.ts` (3 tests)** & **`apps/web/tests/chat_security.test.tsx` (2 tests):**
  - SSE stream consumption with `ReadableStreamDefaultReader`, `AbortController` cancellation, Playground parameter forwarding, safe markdown text escaping, and `javascript:` URI neutralization.
- **`apps/gateway/tests/` (10 suites, 39 tests):**
  - Covers retrieval normalization, Roman numeral compounding, Hybrid Routing (`Routes A–F`), bounded conversation repair, `StreamingResponseSanitizer`, salted PBKDF2 & production fail-closed checks, CSRF middleware, login `429` throttling, and atomic `DB.batch` rate limits.
- **Live Multi-Suite Phase 5 Evaluation (`labs/evaluation/evaluate_gateway_phase5.py`) & Browser E2E:**
  - Executes live Suites B (`60/60`), C (`16/16` scenarios / `62/62` turns), D (`24/24` multilingual), E (`7/7` adversarial + `10/5` live D1 rate-limit burst), and F (`TTFT` & temperature sweep) alongside Playwright live browser verification (`plan-docs/screenshots/phase5-desktop-persisted-chat.png`). See [23-phase-5-evaluation-report.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/23-phase-5-evaluation-report.md).

### 3.5 Phase 5B Multi-Provider & Conversational Intelligence Suites
- **`apps/gateway/tests/multi_provider.test.ts` (`9` tests) & `apps/web/tests/multi_provider_ui.test.tsx` (`3` tests):**
  - Brings automated unit coverage to **76 / 76** (`48` gateway Vitest + `13` web Vitest + `15` Python unittest) using mocked `fetch` responses cleanly so unit runs never spend live Groq free-tier quota. Covers GPT-OSS reasoning flags, circuit breakers, external privacy locks, atomic D1 concurrency ceilings, single-hop failover, midstream `interrupted` invariants, Failures A/B/C, and Studio UI panels.
- **Held-Out Live Evaluation (`labs/evaluation/evaluate_phase5b.py`):**
  - Verifies **18 / 18 (100.0%)** across casual chat, coding/math/physics (`"Explain simply"`), playful creative hypotheticals, dynamic 38-record D1 portfolio coverage without repetition, secret isolation, and live Chrome verification ([32-phase-5b-evaluation-report.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/32-phase-5b-evaluation-report.md)).

