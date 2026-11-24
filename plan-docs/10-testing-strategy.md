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
