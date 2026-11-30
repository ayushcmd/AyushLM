# V2 Phase 1 acceptance report — 2026-11-30

**PHASE 1 IMPLEMENTED — PROVIDER ACCEPTANCE STILL PENDING**

Implementation commit `8d559d3` on branch `feat/v2.0-unified-intelligence`, existing draft [PR #21](https://github.com/ayushcmd/AyushLM/pull/21), tracking [Issue #10](https://github.com/ayushcmd/AyushLM/issues/10). Groq and approved Gemini are operational in local tests. OpenRouter has no successfully verified eligible free endpoint and stays disabled. No production configuration, deployment, migration, release or merge occurred. No dependencies or schema changes were added.

## Provider acceptance

| Provider | Exact model | Actual evidence | Local state |
| --- | --- | --- | --- |
| Groq | `openai/gpt-oss-20b`, `openai/gpt-oss-120b` | Live general, advanced, completion and SSE succeeded | Primary, existing limits retained |
| Gemini | `gemini-3.1-flash-lite` | Authentication, exact returned model, compatibility completion and SSE HTTP 200; both synthetic connectivity calls reported 14 input + 2 output tokens | Enabled after owner account confirmation and generation/stream verification; general conversation only |
| OpenRouter | Existing `nvidia/nemotron-3-ultra-550b-a55b:free` remains configured | Original Nvidia route failed strict policy; shortlist probes below also failed acceptance | Disabled, no new model or downstream host activated |

The owner confirmed Default Gemini Project is Free tier with 15 RPM, 500 RPD and 250,000 input TPM. TPD was not displayed. Configured ceilings are 12 RPM, 400 RPD, 200,000 TPM and a self-imposed 100,000 TPD. Existing 10% headroom makes enforcement 10 RPM, 360 RPD, 180,000 TPM and 90,000 TPD. Counting total tokens against the input TPM ceiling is conservative. Gemini daily counters now reset on the Pacific calendar, including DST. Limits apply per project, so unrelated clients can still consume shared allowance. Account values are owner-confirmed, not retrieved through a billing API. No further Gemini account action is required.

OpenRouter's current catalogue was narrowed to free Gemma 4 26B/31B via Google AI Studio and Particle 1 via Particle AI. The 26B `google/gemma-4-26b-a4b-it:free` probe pinned `google-ai-studio`, zero prompt/completion prices and `data_collection=deny`; it returned HTTP 429. Particle `particle-ai/particle-1:free`, pinned `particle-ai/us` with the same restrictions, returned HTTP 404 for both generation and streaming, reporting no endpoint matching the account's Free model training data policy. No relaxed-policy request was sent. The 31B sibling was shortlisted rather than exhaustively probed. A suitable operational replacement was not established.

OpenRouter's provider directory lists Google AI Studio as no training with 55-day retention and Particle AI as no training with zero retention. Particle's terms describe default synchronous inference without persistent raw input/output retention, temporary in-memory processing, content-free operational metadata and legal exceptions. These published policies do not establish current account routing eligibility. Denying data collection is not a zero-retention guarantee. No new downstream host is approved for application traffic. OpenRouter's configured 15 RPM/45 RPD retains additional 10% headroom below its documented basic free 20 RPM/50 RPD allowance.

Sources checked on 2026-11-30 are [Google active quota rules](https://aistudio.google.com/docs/rate-limits), [OpenRouter free allowances](https://openrouter.ai/collections/free-models), [provider policies](https://openrouter.ai/providers), [provider logging](https://openrouter.ai/docs/guides/privacy/provider-logging), [Particle terms](https://particle.ai/terms) and [Particle privacy](https://particle.ai/privacy). Model IDs, prices and failures are captured in `evaluation/v2-acceptance-openrouter-shortlist.json`, `v2-acceptance-connectivity.json` and `v2-acceptance-gemma-probe.json`.

## Live execution and controlled faults

The local Hono routes used existing migrations in ephemeral SQLite, real configured credentials and only synthetic general prompts. The harness supplies public/owner auth contexts directly; it is not a production perimeter test. Existing security regression tests cover the middleware separately.

- Actual Groq → Gemini → Groq review/synthesis completed for technical and reasoning questions. Only the final answer was returned. A final live SSE check completed HTTP 200 in 5,121 ms with three real provider calls and `[DONE]`.
- An injected pre-stream Groq HTTP 503 fell back to live Gemini with one coherent completion. Latest controlled run completed HTTP 200 in 1,791 ms.
- Injected all-provider outage returned HTTP 503 after three attempts. Injected midstream interruption emitted the existing retryable error after visible content, made only one outbound attempt and did not append a fallback answer.
- A real Gemini stream was cancelled after its first content chunk and normalized to `aborted`. No live provider quota was deliberately exhausted.
- An artificially exhausted Gemini ledger blocked outbound Gemini requests. A public education fixture returned the deterministic D1 answer with zero provider calls.

`v2-acceptance-focused.json`, `v2-acceptance-monitor.json` and `v2-acceptance-faults.json` separate live calls from injected failures. The faults dashboard includes artificial counters/circuit restoration for test setup and must not be used as a real health snapshot.

## Paired response evaluation

Identical questions, temperature, output limit and predeclared criteria covered technical correction, Python primality, induction, encouragement, Hindi and follow-up arithmetic. Assistant manual review assigned correctness 0–4, relevance 0–2, completeness 0–2 and clarity/format 0–2. This is a six-question, non-blind sample without an independent judge.

| Scored successful pairs | Groq-only | Collaborative engine enabled |
| --- | --- | --- |
| Score | 60/60 | 60/60 |
| Unsupported factual claims observed | 0 | 0 |
| Median full response latency | 1,279.5 ms | 5,623 ms |
| Outbound generation attempts | 7 | 13 |
| Accounted tokens | 2,968 | 5,598 |

The engine selectively collaborates; simple turns may use one provider or fallback. The coding case recovered through the bounded final path. Hindi used Gemini directly under Groq quota pressure. Two original follow-up attempts returned quota-blocked HTTP 503 with zero outbound calls. Their evidence is retained; the successful supplemental identical follow-up pair is scored above. Accounted tokens include internal calls and conservative failed-attempt reservations, not just billed usage. Initial pre-fix failures and the initial imperfect baseline configuration remain in `v2-acceptance-initial.json` for audit and are excluded from scoring. The final criteria and per-case scores are in `v2-acceptance-quality-summary.json`.

No quality improvement was observed. Local `INFERENCE_ROUTING=prefer_groq` and `INFERENCE_COLLABORATION=false` retain fast Groq processing with verified Gemini fallback. Optional bounded collaboration remains implemented and live-tested. New providers retain both personal knowledge permissions disabled. The example environment keeps activation disabled pending each installation's verification.

## Implementation refinements and verification

Live tests exposed and corrected generic technical questions being treated as personal follow-ups, general answers being constrained to empty personal notes, explicit Hindi requests being missed, and advanced final synthesis consuming its output allowance in reasoning. The general classification rule remains guarded against named/personal/project context. Final synthesis requests low reasoning effort without increasing the user's token limit. Full-history, retrieval, draft and fallback privacy checks remain enforced.

Unknown failed-request usage now retains conservative quota reservations. End-to-end duration and TTFT include preparation/review. Studio retains Blue Glass and displays the revised terminology, actual configured/enabled states, recent observed success, provider daily accounted usage and disabled reasons. Recent-success state is in-memory per registry instance; no success is fabricated from configuration.

Final checks passed on 2026-11-30. Gateway 92/92, web 24/24 and Python 15/15, totaling **131/131**. Both TypeScript checks and production Vite build passed. Build output is 372.26 kB JS, 103.09 kB gzip, and 31.58 kB CSS, 6.87 kB gzip. No browser exceptions were observed. Desktop/mobile screenshots replay the recorded local live gateway monitoring response with synthetic prompts; authentication is a preview fixture. They are local UI renders, not production screenshots. The prior screenshot is retained as `studio-providers-before.png`.

The remaining acceptance blocker is OpenRouter free endpoint availability under strict policy and downstream approval. Keep PR #21 draft, leave Issue #10 open and defer Phase 2. No owner privacy relaxation is requested. When a candidate becomes operational under the existing restrictions, verify it and obtain explicit downstream-host approval before application activation. No further implementation work can establish that external eligibility today.
