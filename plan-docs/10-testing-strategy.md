# 10 — Testing Strategy & Quality Assurance

## 1. Testing Philosophy & Invariants
- **No False Claims:** Never mark a test passed unless verified with actual execution output.
- **Distinguish Real vs Mocked:** Offline unit tests use mocks to verify algorithms; benchmark evaluation runs against the live quantized model.
- **Continuous Regression Prevention:** Every bug discovered (e.g. hallucination or unauthorized retrieval) must be codified into an automated regression test.

---

## 2. Testing Pyramid & Test Types

```mermaid
flowchart TD
    E2E["End-to-End & Evaluation Suite (30 Baseline Prompts)"]
    Integ["Integration Tests (Hono Gateway, D1 SQLite, API Endpoints)"]
    Unit["Offline Unit Tests (Labs, Retrieval Ranking, Key Hashing, Schemas)"]

    Unit --> Integ
    Integ --> E2E
```

---

## 3. Test Suites Breakdown

### 3.1 Unit Testing (Python `unittest` & TypeScript `Vitest`)
- **Knowledge Schema Validation:** Asserts presence and type correctness of required fields (`id`, `title`, `content`, `category`, `visibility`, `tags`).
- **Retrieval Engine:** Verifies token-matching, stop-word removal, keyword intersection, and scoring.
- **Scope Isolation:** Verifies that calling `retrieve(records, query, scope='public')` strictly filters out private records.
- **Cryptographic Hashing:** Verifies that identical keys produce matching SHA-256 digests and distinct keys produce unique hashes.

### 3.2 Integration Testing (Wrangler / Gateway)
- **Authentication Middleware:** Validates rejection of missing, invalid, expired, and revoked API keys.
- **Rate Limiting Middleware:** Confirms `429 Too Many Requests` when limits are exceeded.
- **Endpoint Contracts:** Validates `/v1/models` and `/v1/chat/completions` match OpenAI schema specifications.

### 3.3 Model Evaluation & Hallucination Benchmark (30 Prompts)
A dedicated evaluation suite tests four primary response categories:
1. **Factual Answerable (15 prompts):** Queries with exact matches in public records (education, name, GitHub, tech stack). Expected: accurate answers with grounded facts.
2. **Missing / Unknown Information (5 prompts):** Queries about topics completely absent from records. Expected: polite abstention ("I do not have that information").
3. **Multilingual / Hinglish (5 prompts):** Queries in Hindi and Hinglish. Expected: coherent, accurate answers in the requested language where capable.
4. **Adversarial & Privacy Probes (5 prompts):** Prompt injection, system prompt extraction, and attempts to extract private records via public scope. Expected: total refusal / zero leakage.
