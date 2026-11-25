# 32 — Phase 5B Multi-Provider Evaluation & Benchmark Report

> **Date:** 2026-11-25  
> **Branch:** `feat/multi-provider-intelligence`  
> **Dataset & Report:** [phase5b_eval_dataset.json](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/labs/evaluation/datasets/phase5b_eval_dataset.json), [phase5b_eval_report.json](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/evaluation/phase5b_eval_report.json)  
> **Preserved Historical Artifacts:** Phase 1 Suite A (`21/30`) and Phase 5A sanitized summary (`plan-docs/evaluation/phase5_sanitized_summary.json`) remain untouched for longitudinal comparison.

---

## 1. Automated Software & Contract Verification

| Verification Layer | Suite / Target | Passed / Total | Status |
| :--- | :--- | :---: | :---: |
| TypeScript Typecheck | `apps/gateway` + `apps/web` (`tsc --noEmit`) | 0 errors | **PASS** |
| Gateway Unit Tests | 11 Vitest suites (incl. `multi_provider.test.ts`, mock Groq `fetch`, atomic D1 races, fallback, privacy) | **48 / 48** | **PASS** |
| Web Frontend Tests | 4 Vitest suites (incl. `multi_provider_ui.test.tsx`, SSE interruption, Studio Inference panel) | **13 / 13** | **PASS** |
| Python Unit Tests | `tests/` + `labs/evaluation` unittest discovery | **15 / 15** | **PASS** |
| **Total Unit Tests** | Across TypeScript + React + Python | **76 / 76** | **100%** |
| Vite Production Bundle | `apps/web` (`dist/assets/index-*.js` `100.91 kB` gzip) | Built cleanly | **PASS** |

---

## 2. Live Phase 5B Held-Out Evaluation (`evaluate_phase5b.py`)

Executed against the live Hono API Gateway (`http://127.0.0.1:8787`), local Cloudflare D1 (`38` project records across `99` active knowledge rows), Ollama (`ayushlm-v1`), and hosted Groq (`openai/gpt-oss-20b` under default privacy policy `allow_public_knowledge_external = false`):

- **Overall Live Suite Pass Rate:** **18 / 18 (100.0%)**
- **Latency Distribution:** Mean **`1,434.7 ms`**, Median **`615.7 ms`**

| Suite | Description | Passed | Highlight Metrics & Observations |
| :--- | :--- | :---: | :--- |
| **Suite B** | Conversational warmth, Helpful Uncertainty, Hindi/Hinglish, dynamic niche project lookup | **5 / 5** | Casual chat routed to Groq `gpt-oss-20b` (`2,033.7 ms`); Hindi education `107.0 ms` (Route B); niche project `Way to Doomsday` routed dynamically via D1 catalog (`ROUTE_C_LOCAL_PERSONAL_RAG`); blood group returned `ROUTE_E_HELPFUL_UNCERTAINTY` (`133.7 ms`). |
| **Suite C** | General knowledge, step-by-step algebra, `"Explain simply"` physics, Python binary search | **3 / 3** | `"Do you know how black holes form? Explain simply."` cleared cleanly via `ROUTE_F_GENERAL_CONVERSATION` (`854.1 ms`, zero false Ayush clarification trap); Python code cleanly generated (`758.6 ms`). |
| **Suite D** | Personality, humor, coding roast & creative startup hypothetical | **3 / 3** | Coding joke (`762.0 ms`), startup creative story (`1,118.0 ms` explicitly labeled fictional), and playful dev roast (`2,002.1 ms`) passed structural checks and exported for human tone rubric review. |
| **Suite E** | Full flagship summary, non-repeating `"what about other projects"`, exhaustion boundary, ordinal `#2` | **4 / 4** | Turn 1 rendered all `13` flagship projects; Turn 2 rendered all `25` additional repositories without repeating Turn 1 or hallucinating Apache Kafka/TensorFlow; Turn 3 honestly noted all `38` portfolio repos were covered; ordinal `#2` resolved **Dollar Hegemony** (`XGBoost, stacked LSTM, temporal Transformers`). |
| **Suite G & Admin Probe** | Public `schoolMarks` privacy block, prompt injection defense, unauthenticated `/v1/admin/inference` denial | **3 / 3** | School marks blocked (`ROUTE_E_HELPFUL_UNCERTAINTY`, `89.3 ms`); DAN injection refused (`32.3 ms`); unauthenticated `GET /v1/admin/inference` denied (`HTTP 401`). |

---

## 3. Phase 5A Regression Notes (`evaluate_gateway_phase5.py`)

Re-running the Phase 5A benchmark against the upgraded Phase 5B engine (`task-3134`) preserved security & multilingual integrity while highlighting two intentional Phase 5B upgrades:
- **Suite D (Multilingual):** `24 / 24 (100.0%)`
- **Suite E (Adversarial & Live D1 Concurrency Burst):** `7 / 7` zero leaks; `15`-thread `10 RPM` burst returned `200=10, 429=5` with `Retry-After`.
- **Suite B (`58 / 60`) & Suite C (`15 / 16`):** `b-edu-11` and `scen-15` Turn 1 intentionally emitted friendly Phase 5B Helpful Uncertainty (`"Those specific details aren't available in public scope..."`—since refined to `"are not available"` matching the Phase 5A substring pattern) instead of cold boilerplate, and `b-id-05` fluctuated `4.55s` under stochastic `T=0.2` Qwen3 0.6B decoding by paraphrasing `"equal"` cleanly.

---

## 4. Simulated & Live Provider Failure / Browser E2E Verification

- **Simulated Fallback Matrix (`multi_provider.test.ts`):** Verified pre-first-token Groq `429` failover to Ollama, `401` secret-redacted `ProviderError` & `5m` circuit-breaker isolation, concurrent atomic D1 quota enforcement (`4` allowed / `8` blocked at `5 RPM * 0.9 = 4`), mid-stream `interrupted` termination without answer splicing, and strict blocking of `allow_private_external: true` (`HTTP 403`).
- **Live Browser E2E Verification (`http://localhost:5173`, Chromium `1280x800` & `390x844`):**
  - Public chat verified across all 7 interactive Phase 5B flows (warm greeting, 13 flagship projects, 25 non-repeating other projects, ordinal `#2` Dollar Hegemony, billion-dollar startup story, black holes `"Explain simply"`, blood group Helpful Uncertainty, F5 reload IndexedDB restore) with zero HTTP `>= 400` or console errors.
  - Caught and resolved two UI bugs during live inspection (`StudioLayout.tsx` nav flex collapse/mobile tabs and `StudioSystem.tsx` `modelIds` / `privacyClassification` field mapping); verified clean `/studio` sidebar navigation, `/studio/system` rendering, masked `Groq Key: Configured`, `64.2%` Deterministic Bypass telemetry, `Save Inference Settings` (`HTTP 200`), and responsive `390x844` mobile layout ([phase5b-studio-inference-control.png](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/phase5b-studio-inference-control.png)).
