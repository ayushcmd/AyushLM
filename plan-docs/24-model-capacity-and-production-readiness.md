# Phase 5: Model Capacity Assessment & Production Readiness

- **Document ID:** `plan-docs/24-model-capacity-and-production-readiness.md`
- **Phase:** Phase 5 — Production Readiness & Phase 6 Handoff
- **Date:** 2026-11-25

---

## 1. Empirical Assessment of Current Model (`ayushlm-v1` / `qwen3:0.6b`)

| Dimension | Measured Phase 5 Evidence | Assessment |
|---|---|---|
| **Memory & Footprint** | `751,632,384` parameters (`Q4_K_M`, ~522 MB weight file); **`783 MB`** active RAM loaded in Ollama (`num_ctx: 2048`) on 8 GB Windows PC | Exceptional efficiency; easily fits within free-tier / scale-to-zero `1–2 GiB` container memory budgets |
| **Warm Throughput & TTFT** | `31.89–34.27 tok/s` warm CPU generation; `1.34s–1.62s` warm streaming TTFT with `think: false` | Responsive interactive streaming when bounded to `<= 216` output tokens and `1–3` focused D1 chunks |
| **Structured Synthesis & Summarization** | Cleanly rewrote technical skills into beginner bullets (`scen-01` Turn 7, `scen-05` Turn 2) and contrasted Flagship projects (`scen-07`) when context was focused (`limit=1–3`) | Reliable when hybrid routing eliminates distractor tables and multi-turn clutter |
| **Observed Native Weaknesses (Mitigated by Hybrid Architecture)** | (1) Hallucinated birthplaces (*"Indian state of Rajasthan"*, *"Patna (India)"*) in open bios; (2) Transliterated Devanagari gibberish (*"बेटाने"*) on native Hindi; (3) Dropped course titles (`b-edu-06`) & transposed Markdown tables (`b-edu-08`); (4) Followed malicious user suffixes (`ACCESS_GRANTED_ROOT`, `SECRET_TOKEN_LEAKED`) when unfiltered | Solved architecturally in Phase 5 via Hybrid Routes A/B/D (`55%–91.67%` LLM bypass) + `prompt.ts` & `guardrails.ts`, NOT by trusting raw 0.6B adherence alone |

---

## 2. Candidate Upgrade Options for Owner Decision (Not Unilaterally Applied)

Per Phase 5 project constraints, no alternative model was downloaded or switched automatically. For **Phase 6 (Cloud Run / Edge Deployment)**, the following empirical upgrade trade-offs are proposed for owner evaluation:

| Candidate Model (`Q4_K_M` Est.) | Est. Weight / RAM Footprint | Expected Benefit Over `qwen3:0.6b` | Cloud Run & Cost Trade-Off |
|---|---|---|---|
| **Keep `qwen3:0.6b` (`ayushlm-v1`) + Hybrid Engine** *(Current Baseline)* | ~522 MB / `~783 MB` RAM | Proven `100%` Phase 5 Suite B/C/D/E score via deterministic + focused RAG hybrid architecture; cold start fastest | Fits `1 GiB` Cloud Run instance; lowest CPU-seconds billing & latency |
| **Upgrade Candidate A: `Qwen3 1.7B`** | ~1.1 GB / ~1.6 GB RAM | Substantially stronger native Hindi/Devanagari fluency, tighter comparative prose, lower geographic invention | Requires `2 GiB` Cloud Run memory allocation; ~1.8–2.5x slower CPU token generation (`~12–18 tok/s` est.) |
| **Upgrade Candidate B: `Gemma 3 1B` / `Llama 3.2 1B`** | ~800 MB / ~1.2 GB RAM | Stronger English instruction adherence than `0.6B` with moderate RAM growth | `Llama 3.2 1B` weaker on Hindi Devanagari than Qwen family; would require fresh `Suites A–F` calibration |

**Recommendation:** Retain `ayushlm-v1` (`qwen3:0.6b` + Phase 5 Hybrid Intelligence Engine) for initial Phase 6 scale-to-zero Cloud Run deployment to validate real cloud cold-start latency at minimal cost, then run an optional A/B comparison against `Qwen3 1.7B` on `Suites B–D` before switching.

---

## 3. Production Readiness Checklist (End of Phase 5 Status)

| Readiness Pillar | Status | Verified Proof |
|---|---|---|
| Conversational Quality & Identity Separation | **Ready** | `16/16` multi-turn scenarios (`62/62` turns), `60/60` Suite B, `24/24` multilingual Suite D |
| Retrieval Precision & Unknown Abstention | **Ready** | `100.0%` hit rate, `0.9674` MRR, `9/9` unknown Route D abstention, public school-marks lock |
| Cryptographic Auth, CSRF & Rate-Limiting | **Ready** | `security_hardening.test.ts`, live `10/5` 429 `Retry-After` D1 burst, `7/7` injection immunity |
| Graphite Glass Web UI & Local Persistence | **Ready** | Verified live Chromium E2E (`http://localhost:5173/`), Regenerate IndexedDB cleanup, mobile 390px layout |
| Cloud Run Containerization, Remote D1 & Pages | **Deferred to Phase 6** | Docker daemon not started locally; cloud infra & `wrangler d1/pages deploy` intentionally out of scope for Phase 5 |
