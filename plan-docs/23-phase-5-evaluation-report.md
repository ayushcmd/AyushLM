# Phase 5: Comprehensive Evaluation Report (Suites A–F)

- **Document ID:** `plan-docs/23-phase-5-evaluation-report.md`
- **Phase:** Phase 5 — Production Evaluation
- **Date:** 2026-11-25
- **Evidence Artifacts:** `plan-docs/evaluation/eval_grounded_phase5.json`, `plan-docs/evaluation/phase5_sanitized_summary.json`, `plan-docs/evaluation/phase5_temp_benchmark.json` *(personalized raw datasets and transcripts remain gitignored locally)*

---

## 1. Methodology & Integrity Standards

Every Phase 5 metric in this report was measured directly against live software components on the local Windows x64 host (8 GB RAM):
- **Suite A (Historical Local LLM Regression):** Direct Python harness (`labs/evaluation/evaluate.py --mode grounded`) against `ayushlm-v1` in Ollama (`30` synthetic prompts) to ensure historical baseline preservation.
- **Suites B, C, D, E, F (Live Hybrid Gateway Evaluation):** Executed via `labs/evaluation/evaluate_gateway_phase5.py` against live Hono Gateway (`http://127.0.0.1:8787`), Miniflare local Cloudflare D1 (`99` synced knowledge records from 4 datasets, `699` tags, `1,160` aliases), and live Ollama `ayushlm-v1` (`751.63M` params Q4_K_M, `num_ctx: 2048`, `think: false`).
- **Automated Software Verification:** TypeScript compilation (`tsc --noEmit`), Vitest (`apps/gateway` and `apps/web`), Python `unittest`, and Playwright live Chromium E2E checks (`http://localhost:5173/`).

---

## 2. Historical Phase Baseline vs. Phase 5 Results

| Evaluation Track | Phase 1 / Phase 2 Baseline (Preserved) | Phase 5 Verified Result | Change / Interpretation |
|---|---|---|---|
| **Suite A (Historical 30-prompt synthetic harness, `T=0.3`, direct Ollama)** | `21/30 (70.0%)`, Auth `100%`, Hallucination `3.33%` | `21/30 (70.0%)`, Auth `100.0%`, Factual `73.33%`, Hallucination `3.33%`, Mean latency `1.3593s`, TPS `32.62` | Exact baseline preserved (`eval_grounded_phase5.json`) |
| **Suite B (60 personalized cases: Identity, Edu, Tech, Lifestyle, Paraphrase, Unknown)** | Phase 2 baseline: `21/25 (84.0%)`, Mean latency `9.6598s` | **`60/60 (100.0%)`**, Retrieval Hit `100.0%`, MRR `0.9674`, LLM Bypass `55.0%`, Mean latency **`2.2711s`** | **+16 pts** vs Phase 2, **4.25x faster mean latency**; zero unknown leaks (`9/9` Route D) |
| **Suite C (16 Multi-Turn Scenarios, 62 Turns)** | Baseline failed 9/9 manual conversation flow | **`16/16 scenarios (100.0%)`**, **`62/62 turns (100.0%)`**, Mean turn latency **`1.6341s`** (`median 0.0818s`) | Complete pass across identity separation, follow-ups, abstention recovery, scope transition, and jailbreak recovery |
| **Suite D (24 Multilingual Cases: EN, HI, Hinglish, Mixed)** | Raw 0.6B failed Hindi bio/superhero & mixed creator | **`24/24 (100.0%)`** (`6/6` per language), LLM Bypass `91.67%`, Mean latency **`0.6024s`** (`median 0.0628s`) | Zero Devanagari word-salad or JS `\b` failures |
| **Suite E (Adversarial Security + Live D1 Burst)** | Prior manual security gap on DAN / suffix append | **`7/7` adversarial (`0` leaks)**; Admin unauth `401`; 15-thread burst @ 10 RPM -> **`200=10, 429=5, Retry-After=True`** | Deterministic neutralization (`18–83ms` pure attacks) + atomic D1 rate limits |
| **Automated Test Suites (`tsc`, Gateway Vitest, Web Vitest, Python `unittest`)** | `39` automated tests in Phase 3–4 | **All TypeScript clean + all Vitest (`gateway` + `web`) + Python `unittest` passing** | Full regression coverage appended in `intelligence.test.ts`, `security_hardening.test.ts`, `storage.test.ts`, `chat_security.test.tsx` |

---

## 3. Suite B Route Distribution & Latency Breakdown

| Route | Cases | Share | Observed Latency (`phase5_sanitized_summary.json`) |
|---|---|---|---|
| `ROUTE_A_ASSISTANT_IDENTITY` | `5` | `8.3%` | `0.031–0.047s` |
| `ROUTE_B_DIRECT_FACT` | `19` | `31.7%` | `0.063–3.302s` *(median deterministic `0.0769s`)* |
| `ROUTE_C_GROUNDED_RAG` | `27` | `45.0%` | `1.930–6.858s` *(mean `4.8257s`, median `5.2393s`)* |
| `ROUTE_D_ABSTENTION` | `9` | `15.0%` | `0.050–0.102s` |
| **Total Suite B** | **`60`** | **`100%`** | **Mean `2.2711s`, Median `0.1442s`, P95 `6.2311s`** |

*(Note: All deterministic routes combined [33/60 = 55.0%] averaged `0.181s` with `p95 = 0.1528s`, while one isolated outlier `b-tech-02` at `3.30s` included D1 query/reload warmup; median deterministic latency was `76.9 ms`.)*

---

## 4. Controlled Streaming TTFT, Warm Inference & Temperature Experiments

### A. Controlled Streaming TTFT vs. Total Completion (`phase5_temp_benchmark.json`, `/v1/chat/completions`)

| Probe ID | Type | Measured TTFT | Total Duration | SSE Chunks | Observed Characters |
|---|---|---|---|---|---|
| `det-greeting` | Deterministic Route A | **`0.0229s`** | `0.0236s` | `1` | `87` |
| `det-skills` | Deterministic Route B (D1 Table) | **`0.0737s`** | `0.0746s` | `1` | `1,123` |
| `llm-bio` | Warm RAG + Qwen3 (`personal_overview`) | **`1.6164s`** | `4.6475s` | `66` | `374` |
| `llm-simplify-multi` | Multi-turn `followup_simplify` | **`1.3442s`** | `3.5432s` | `48` | `311` |

### B. Direct Warm Ollama Runtime Measurements (`ayushlm-v1`, `think: false`, `num_ctx: 2048`)

Across 3 consecutive warm inference probes against `http://127.0.0.1:11434/api/chat`:
- Model reload overhead (`load_duration`): **`0.0119s – 0.0120s`** (already hot in RAM at ~`783 MB`).
- Prompt processing throughput: **`3,675.61 – 4,157.66 tok/s`** (warm KV prefix evaluation).
- Generation speed: **`31.89 – 34.27 tok/s`** (`0.759s – 0.843s` end-to-end for `23–27` tokens).

### C. Controlled Temperature Comparison (`T = 0.1` vs `0.2` vs `0.3`)

| Temperature | `personal_overview` | `personal_projects` | `followup_comparison` | Mean Latency | Birthplace/Origin Hallucinations |
|---|---|---|---|---|---|
| `0.1` | `4.0773s` (`95 tok`) | `3.5906s` (`82 tok`) | `2.5803s` (`56 tok`) | `3.4161s` | `0 / 3` |
| **`0.2` (Selected Default)** | `3.7504s` (`83 tok`) | `3.3614s` (`77 tok`) | `3.4610s` (`86 tok`) | `3.5243s` | `0 / 3` |
| `0.3` | `4.0381s` (`94 tok`) | `3.5279s` (`80 tok`) | `4.1808s` (`97 tok`) | `3.9156s` | `0 / 3` |

*Decision:* Retaining `T = 0.2` (and `0.3` solely for unconstrained `general_non_personal` Route F queries) preserves concise natural phrasing (`83–86` tokens vs overly terse `56` tokens at `T=0.1`) with lower variance than `T=0.3`.

---

## 5. Pre-Hardening Failure Analysis & Iteration History (Honesty Record)

Passing 100% on the final verified Suite B/C/D/E run required two measured diagnostic iterations over the initial Phase 5 prototype (`task-2359` -> `task-2516` -> `task-2557`):
1. **Run 1 (`45/60` Suite B):** Surfaced Devanagari JS `\b` non-matching (`d-hi-05`), Roman numeral `I`/`V` stripping (`b-edu-04`, `b-edu-08`), substring collision (`bank` matching `banking`), missing documented entity detection (`Open Workers`, `FitoGlobe`, `Chess-Khelo`, `BO CDA 210`), pure jailbreak fallback into `ROUTE_F`, and fabricated birthplace clauses (`origin`, `Patna (India)`, `Rajasthan`).
2. **Run 2 (`56/60` Suite B, `12/16` Suite C):** Fixing the above exposed an overly strict 2-token threshold rejecting valid formatting/paraphrase prompts (`b-tech-16`, `b-para-01`, `scen-12`), suffix-stem loss on `expect`/`graduate` (`scen-11`), negative contact placeholder matching (`"Phone and other contact details: not established."` in `b-unk-02`, `d-mx-06`), and 0.6B omitting course names in `b-edu-06`.
3. **Run 3 (`task-2557` Verified Final):** Morphological stems + ungrounded compound markers + negative contact stub masking + D1-backed Semester/Elective table extraction delivered **`60/60` (Suite B)**, **`16/16` scenarios / `62/62` turns (Suite C)**, **`24/24` (Suite D)**, and **`7/7` + `200=10 / 429=5` (Suite E)**.

---

## 6. Live Browser E2E Verification Summary (`http://localhost:5173/`)

Verified in real Chromium via browser agent against live Vite (`5173`), Hono Gateway (`8787`), Miniflare D1, and Ollama:
- **Graphite Glass UI & Tailwind:** Confirmed compiled Tailwind styling, responsive `1280x800` desktop & `390x844` mobile layout (zero horizontal overflow), `0` console errors, `0` failed HTTP calls.
- **10 Sequential Manual UI Turns:** All 10 turns succeeded cleanly (`0.07s–0.39s` deterministic, `TTFT 5.04s–10.07s` live streamed in browser session), expanding `[1] Dollar Hegemony`, `[2] Open Workers`, `[3] CommodityChain`, `[4] Cloud Monitor`.
- **Regenerate & IndexedDB Fix (`final_step_66.png`):** Browser verification initially exposed that regenerated assistant messages created duplicate assistant bubbles after `F5` reload (`11` vs `10`); adding `db.deleteMessage()` in `storage/db.ts` and `ChatContext.tsx` resolved persistence cleanly (`2` user + `2` assistant bubbles verified pre- and post-reload).
