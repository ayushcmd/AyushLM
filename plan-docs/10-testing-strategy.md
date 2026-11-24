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
- **`apps/web/tests/storage.test.ts` (4 tests):**
  - Asynchronous IndexedDB initialization (`ayushlm_chat_v1`).
  - Strict namespace isolation between `'guest'` and `'owner'` threads.
  - Cascading deletion of parent conversation and child messages.
  - Full backup export/import (JSON and Markdown formats).
- **`apps/web/tests/api_client.test.ts` (4 tests):**
  - SSE stream consumption and chunk concatenation with `ReadableStreamDefaultReader`.
  - Immediate fallback handling for instant JSON abstention responses.
  - Client-side request cancellation via `AbortController`.
  - Error propagation and HTTP status code normalization.
- **`scripts/capture_screenshots.mjs` (15 visual test checkpoints):**
  - Headless Playwright Chromium visual test harness.
  - Captures high-DPI screenshots across desktop (1440×900) and mobile (375×812) viewports.
  - Verifies visual rendering of Splash Screen, Chat, Citations, Mobile Drawer, and all 9 Studio administration tabs into `plan-docs/screenshots/`.

