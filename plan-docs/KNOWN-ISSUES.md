# Known Issues & Technical Discrepancies

This document tracks unresolved edge cases, upstream bugs, runtime discrepancies, and transient behaviors observed in the AyushLM project.

---

## 1. Verified & Documented Architectural Observations

### ISSUE-001: Nominal 0.6B Tag vs Installed 751.63M Parameter Count
- **Observed Behavior:** `ollama show qwen3:0.6b` and `/api/show` report `parameter_size: 751.63M` (`general.parameter_count: 751,632,384`), whereas the model tag is `qwen3:0.6b`.
- **Root Cause & Verification:** Verified directly from GGUF metadata. The 28 decoder layers ($d=1024, d_{ff}=3072, H_q=16, H_{kv}=8$) account for $\approx 440.46\text{M}$ backbone parameters. The untied input embedding matrix ($151,936 \times 1024$) and language modeling output head ($151,936 \times 1024$) account for $\approx 311.17\text{M}$ parameters. $440.46\text{M} + 311.17\text{M} = 751.63\text{M}$.
- **Resolution / Status:** Verified against GGUF metadata and fully documented in `study-lm/03-llm-fundamentals/README.md`. Working as designed; the nominal tag represents the non-embedding backbone size class.

### ISSUE-002: Ollama Interactive CLI `/no_think` Suffix Behavior
- **Observed Behavior:** During baseline Experiment 3, entering `/no_think` inside `ollama run qwen3:0.6b` did not suppress the displayed `<think>...</think>` output block.
- **Root Cause Analysis:** In Ollama 0.40.x, prompt suffix directives can be overridden by model template defaults when `thinking.default` is set to `true`. Programmatic API calls using the JSON payload field `"think": false` or stripping thinking blocks at the gateway level provide deterministic control.
- **Resolution / Status:** Verified and enforced programmatically in `labs/chat.py` via `"think": false`.

### ISSUE-003: Windows PATH Reloading in Non-Interactive Shells
- **Observed Behavior:** In freshly spawned sub-processes or certain PowerShell sessions, `ollama` is not discovered on PATH if the user environment variables were updated after the parent process launched.
- **Mitigation:** Use the fully qualified binary path `C:\Users\ASUS\AppData\Local\Programs\Ollama\ollama.exe` or alias in local development scripts.

---

## 2. Phase 2 Observations & Outstanding Limitations

### ISSUE-004: Qwen3 Thinking-Mode Generation Latency (RESOLVED in Phase 4)
- **Observed Behavior:** Mean response latency increased from 1.44s in Phase 1 (Suite A baseline) to 9.66s in Phase 2 (Suite B personalized).
- **Controlled Diagnosis & Root Cause:**
  1. Detailed profiling showed that database retrieval and query normalization execute in $< 5$ ms.
  2. Qwen3 is natively pre-trained with internal chain-of-thought ("deep thinking") behavior. When rich context (~1,200 chars) was provided, the model generated 400–700 characters of internal reasoning tokens into `message.thinking` before emitting user-facing content.
  3. When `num_predict` was set to a small limit (128 tokens), the model hit `done_reason: length` while still inside its thinking block.
- **Resolution & Verification (Phase 4):**
  - Configured `think: options?.think ?? false` in the Ollama inference provider payload (`apps/gateway/src/inference/ollama.ts`).
  - Empirical verification proved passing `think: false` reduces total prompt/generation tokens from 173 to 44 and generation time from 6.88s down to 1.87s (3.6x speedup).
  - First visible content tokens are emitted immediately in stream chunk 1 with near-zero prefill delay. Residual `<think>` tags are also sanitized at the gateway.
- **Status:** **RESOLVED** in `feat/studio-frontend`.

### ISSUE-005: Personalized Evaluation Benchmark Sample Size (RESOLVED in Phase 5)
- **Observed Behavior:** The initial Phase 2 personalized evaluation suite executed 25 test cases rather than the proposed 60-case target.
- **Resolution & Verification (Phase 5):** Expanded to `Suite B` (60 personalized single-turn cases across Public/Owner scopes), `Suite C` (16 multi-turn scenarios / 62 turns), `Suite D` (24 multilingual EN/HI/Hinglish/Mixed cases), and `Suite E` (7 adversarial injections + 15-thread live D1 burst), all achieving `100%` pass rates in `task-2557`.
- **Status:** **RESOLVED** in `feat/production-evaluation`.

### ISSUE-006: Security Verification Breadth & Adversarial Boundary Limitations (RESOLVED for Phase 5 Local/Edge Gate)
- **Observed Behavior:** Early Phase 2–4 testing covered narrow injection probes and lacked full timing-safe, CSRF, brute-force throttling, and concurrent D1 rate-limit burst verification.
- **Resolution & Verification (Phase 5):** Hardened `owner.ts` (`timingSafeEqual` SHA-256 + salted PBKDF2 + production fail-closed), `routes/auth.ts` (5-attempt lockout + session fixation deletion), `middleware/csrf.ts`, atomic `DB.batch` rotation, `prompt.ts`, and `guardrails.ts`; verified by `security_hardening.test.ts` and live `Suite E` (`7/7` injection blocks + `200=10 / 429=5 Retry-After` burst).
- **Status:** **RESOLVED** for Phase 5 Gateway perimeter (remote cloud perimeter testing remains scheduled in Phase 6/7).

### ISSUE-007: Native Qwen3 0.6B Generative Limits Under Unconstrained Synthesis (RETIRED FOR V1.0 PRODUCTION)
- **Observed Behavior:** Under unconstrained prompting, `ayushlm-v1` (`751.63M` Q4_K_M) exhibited geographic birthplace inventions (*"Patna (India)"*, *"Indian state of Rajasthan"*), garbled Devanagari transliterations (*"बेटाने"*), dropped Markdown table course titles (`b-edu-06`), and suffix directive compliance (`SECRET_TOKEN_LEAKED`).
- **Resolution & Status:** Mitigated cleanly in Phase 5 via Hybrid Routing (`Routes A–F`), and **retired from active V1.0 production in Phase 6** (`ADR-023`, `ADR-024`) in favor of Groq GPT-OSS (`20B / 120B`). Historical benchmarks remain preserved cleanly.

---

## 3. Phase 6 Live Production Discoveries (Resolved / Documented)

### ISSUE-010: Fresh D1 `POST /v1/admin/knowledge` Foreign Key Violation (`admin-manual`) (RESOLVED)
- **Observed Behavior:** Creating a new knowledge entry from Studio on freshly migrated remote `ayushlm-production` failed with HTTP `500` because `knowledge_records.source_id` (`'admin-manual'`) enforced FK membership in `knowledge_sources` prior to any manual source row existing.
- **Resolution & Status:** **RESOLVED** in `apps/gateway/src/routes/adminKnowledge.ts` by running idempotent `INSERT OR IGNORE INTO knowledge_sources` for `'admin-manual'` before manual record insertion; verified live via private canary creation/deletion in production.

### ISSUE-011: Cloudflare Edge WAF Rejecting Default `Python-urllib` POST `User-Agent` (DOCUMENTED)
- **Observed Behavior:** External automated scripts hitting `https://ayushlm.pages.dev/api/v1/chat/completions` with bare Python default `User-Agent: Python-urllib/3.x` received Cloudflare edge `HTTP 403`.
- **Resolution & Mitigation:** Passing an explicit descriptive client header (`User-Agent: AyushLM-Eval/1.0`, verified `18/18` `200 OK` in `evaluate_phase5b.py`) or integrating directly against the `ayushlm-api` Worker URL avoids generic Python-urllib bot filtering.

### ISSUE-008: Windows Stale Vite Daemon Reload After Branch Operations (OPERATIONAL NOTE)
- **Observed Behavior:** Long-lived `vite` dev daemons surviving across branch merges (`task-1814`) served raw uncompiled `@tailwind` directives and failed `/v1` proxying until restarted.
- **Mitigation:** Restart `npm run dev --workspace=apps/web` after `git checkout`/`merge` modifying `vite.config.ts` or dependencies (`verified fixed in task-2624`).

### ISSUE-009: Phase 5A Project Clipping, `"you"` RAG Trapping, & Studio System Render Bug (RESOLVED in Phase 5B)
- **Observed Behavior:**
  1. `"I want in points of his projects detailed summary"` misrouted to `followup_summarize` / clipped at 4 projects, while `"what about other projects"` hallucinated fake tech (`Failure A`, `Failure B`).
  2. Bare `'you'`/`'your'` in `personalIndicators` and global `followup_simplify` (`!hasHumanNameAyush`) trapped casual/general questions (`"Do you know how black holes form? Explain simply."`) into personal RAG or clarification (`Failure C`).
  3. Initial `/studio/system` live E2E exposed `StudioLayout` flex collapse and `StudioSystem` `availableModels.join()` vs backend `modelIds` mismatch (`TypeError`).
- **Resolution & Verification (Phase 5B):** Resolved via `projectInventory.ts`, `conversationState.ts`, updated `intent.ts` / `normalizer.ts`, `responsePolicy.ts`, and `StudioSystem.tsx` / `StudioLayout.tsx` fixes (`76/76` automated unit tests, `18/18` live `evaluate_phase5b.py`, and clean live browser E2E at `http://localhost:5173/studio/system`).
- **Status:** **RESOLVED** in `feat/multi-provider-intelligence`.

---

## 4. V1.5 Frontend & Visual Verification Observations

### ISSUE-012: Headless Browser Canvas 2D requestAnimationFrame Frame Rate (OPERATIONAL NOTE)
- **Observed Behavior:** In headless Chromium environments without hardware GPU acceleration, synthetic frame rates for Canvas 2D ambient stardust particles measure 15–24 FPS during simultaneous software video recording, whereas real desktop and mobile browsers render smoothly at 60 FPS.
- **Root Cause & Verification:** Backing resolution is capped at `min(devicePixelRatio, 1.5)` to optimize draw performance. Frame delta `dt` is clamped to 32 ms to prevent particle warping during frame drops. Particle animation automatically halts under `prefers-reduced-motion: reduce` and pauses under `document.hidden`.
- **Status:** **VERIFIED & FUNCTIONING AS DESIGNED**. Real hardware renders at native 60 FPS.

## V2 Phase 1 accepted limitations and deferred activation — 2026-11-30

The owner approved completion with Groq primary, verified Gemini fallback and optional collaboration disabled by default. OpenRouter activation is deferred and does not block Phase 1 merge readiness. Privacy restrictions remain unchanged.

The superseded Gemini 3.8 Flash capacity issue is avoided by the owner-approved gemini-3.1-flash-lite model. Owner-confirmed Free tier is 15 RPM/500 RPD/250,000 input TPM. Generation, streaming, cancellation, collaboration and fallback now pass locally with lower configured ceilings. No account TPD is displayed; the application imposes its own daily token cap.

OpenRouter remains disabled. Particle 1 generation/streaming returned HTTP 404 under strict policy, citing account Free model training policy. Free Gemma 4 26B via Google AI Studio returned HTTP 429. Published downstream policies and zero pricing do not establish an eligible operational route or downstream authorization. No restrictions were relaxed.

The six-question assistant-scored comparison showed no quality gain and higher latency. Optional collaboration stays off locally. Two quota-blocked follow-up attempts are preserved alongside a successful supplemental pair. Generic self-contained technical intent, empty-note general prompting, explicit Hindi and final synthesis reasoning-budget issues found in live testing were corrected. The conservative payload privacy detector can still reject benign ambiguous text. Availability observations are per registry instance, not a persistent health history. See v2-phase1-acceptance-report.md for evidence and scope.

---

## 5. Three-Provider Intelligence & Live API Observations — 2026-12-01

### ISSUE-013: Transient Google Gemini `gemini-3.8-flash` High-Demand HTTP `503 UNAVAILABLE` & Stalls (GATED)
- **Observed Behavior:** `GET /v1beta/models/gemini-3.8-flash` and one small synthetic `generateContent` check (`6,421 ms`, `thoughtsTokenCount: 26`) succeeded (`HTTP 200`), while subsequent probes returned `HTTP 503 UNAVAILABLE` (*"This model is currently experiencing high demand"*) after `3,848 ms` (non-streaming) and `22,508 ms` (SSE streaming), and `/v1beta/openai/chat/completions` stalled `98,067 ms` before returning `finish_reason: "length"` with `0` completion tokens.
- **Mitigation & Status:** Activated safe gating (`GEMINI_FREE_TIER_VERIFIED = "false"` in `apps/gateway/wrangler.toml`, `scripts/cicd_policy.py`, and `.env.example`) alongside 1st-failure circuit breaking (`registry.ts`) and bounded `10,000 ms` / `28,000 ms` fallback deadlines (`fallback.ts`). Re-enable only after confirming upstream preview stability and AI Studio RPM/RPD quotas.

### ISSUE-014: Groq Free Tier `8,000 TPM` Burst Headroom & D1 Pre-Stream Fallback
- **Observed Behavior:** Under rapid sequential multi-turn RAG bursts (`> 7,200` tokens within a single 60-second UTC window), Groq's local D1 token headroom gate blocks additional Groq calls until the next minute bucket opens.
- **Mitigation & Status:** Reduced RAG passage budgets (`1600 -> 720` chars), retrieval fan-out (`3–5` records), and conversation history (`2` turns, `240/480` chars), and replaced raw D1 markdown dumps with intent-, count-, and language-aware `buildIntentAwareD1Fallback` responses in `apps/gateway/src/intelligence/fallbackResponder.ts`.

### ISSUE-015: Cloudflare Workers AI `@cf/zai-org/glm-4.7-flash` Default Reasoning Delay & Under-Reported SSE `usage` (RESOLVED)
- **Observed Behavior:** With default `default_enabled: true` reasoning enabled on `@cf/zai-org/glm-4.7-flash`, general fallback inference (`Q18`) stalled `25,583 ms` before first visible token and hit `finish_reason: "length"` at `692` chars; additionally, Cloudflare SSE emitted `usage.completion_tokens: 1` for a `1,532`-character (`Q19`) response.
- **Mitigation & Status:** **RESOLVED.** Disabled unnecessary default chain-of-thought loops (`chat_template_kwargs: { enable_thinking: false }`) for standard fallback calls (`25,583 ms -> 1,964 ms` TTFT, `4,795` chars, `finish_reason: "stop"`), replaced fixed total-stream timers with resettable inactivity timers across all streaming providers, enforced `Math.max(reportedOut, Math.ceil(chars / 4))` conservative token reconciliation for Workers AI, and made `neurons_used` accounting fail closed (`workers_ai_neuron_accounting_unavailable`).
