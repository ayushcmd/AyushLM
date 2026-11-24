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

### ISSUE-005: Personalized Evaluation Benchmark Sample Size (25 vs 60 Target)
- **Observed Behavior:** The initial Phase 2 personalized evaluation suite executed 25 test cases rather than the proposed 60-case target.
- **Root Cause & Rationale:** The four approved owner datasets (`identity.md`, `education.md`, `technical-profile.md`, `lifestyle.md`) provided approximately 41.3 KB of total knowledge. 25 focused cases were crafted to cover all four domains, multi-hop facts, tabular curriculum parsing, unknown personal facts, Hindi/Hinglish queries, and prompt injection without introducing synthetic or fabricated questions.
- **Roadmap:** Expand to 60+ cases in Phase 5 optimization once real external website integration scenarios and extended multi-turn conversations are established.

### ISSUE-006: Security Verification Breadth & Adversarial Boundary Limitations
- **Observed Behavior:** While Phase 2 verified zero credentials via regex scan and demonstrated 100% resistance across 2 prompt injection cases and 100% SQL scope isolation in unit tests, this does not constitute full production security proof.
- **Mitigation & Plan:** Phase 3 introduces structured authorization middleware, constant-time API key verification, sliding window rate limiting, and an expanded suite of automated security tests targeting cross-application escalation, token leakage, and injection bypasses.
