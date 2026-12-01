# Chapter 37: Three-Provider Orchestration, Cloudflare Workers AI Neuron Accounting & Streaming Markdown Engineering

> **Track:** Learning & Conceptual Clarity (`study-lm/`)  
> **Related Code:** `apps/gateway/src/inference/workersAi.ts`, `usage.ts`, `fallback.ts`, `intelligence/intent.ts`, `intelligence/guardrails.ts`, `apps/web/src/utils/markdown.tsx`

---

## 1. Learning Objectives

By studying this upgrade module, you understand:

1. **Multi-provider specialization vs. monolithic routing** across Gemini 3.8 Flash, Groq GPT-OSS 120B, and Cloudflare Workers AI GLM 4.7 Flash under strict free-tier constraints.
2. **Neuron-based quota accounting** on Cloudflare Workers AI and how dollar-per-million token pricing converts into daily integer/decimal neuron budgets.
3. **Why optimistic token pre-reservation + post-stream reconciliation** prevents false starvation under tight per-minute token limits (e.g., Groq's 8,000 TPM ceiling).
4. **Why partial prefix sanitizers in SSE streams must be newline-preserving** when rendering Markdown headings, tables, and fenced code blocks incrementally.
5. **Zero-dependency XSS-safe Markdown parsing** for streaming React UIs with unclosed code fences.

---

## 2. Neuron Mathematics on Cloudflare Workers AI

Cloudflare Workers AI grants **10,000 neurons per day** on the free plan (resetting at `00:00 UTC`), priced against the standard neuron reference rate of **\$0.011 per 1,000 neurons**.

For `@cf/zai-org/glm-4.7-flash` (`$0.0605 / 1M` input tokens, `$0.40 / 1M` output tokens):

$$\text{Input Neurons per 1K tokens} = \frac{0.0605}{0.011} \approx 5.5$$

$$\text{Output Neurons per 1K tokens} = \frac{0.40}{0.011} \approx 36.364$$

$$\text{Total Neurons}(T_{\text{in}}, T_{\text{out}}) = \frac{T_{\text{in}} \cdot 0.0605 + T_{\text{out}} \cdot 0.40}{0.011 \cdot 1000}$$

With AyushLM's mandatory **10% safety headroom** (`effectiveNeurons = 9,000`), D1's atomic conditional `UPDATE ... WHERE neurons_used + estNeurons <= 9000 RETURNING id` ensures a burst of concurrent requests cannot exceed the free daily ceiling.

---

## 3. Token-Per-Minute (TPM) Budget Sizing & Optimistic Reservation

On Groq Free Tier (`openai/gpt-oss-120b`), per-minute token capacity is **8,000 TPM** (`7,200 TPM` after 10% headroom). Note two interactions:

1. Reasoning models spend part of `max_completion_tokens` on hidden reasoning tokens before emitting visible text. Setting `maxTokens` too low (`1024`) causes mid-sentence `finish_reason: "length"` cutoffs even though the user receives only ~650 tokens.
2. Conversely, reserving the entire upper cap (`maxTokens = 2048`) up front in `reserveProviderQuota` means two RAG requests (`~1,600` input + `2,048` reserved output = `3,648` each) saturate `7,200 TPM` immediately.

**Solution:** Decouple generation headroom (`maxTokens: 1500–2400`) from the optimistic pre-reservation estimate (`Math.min(maxTokens, 650)`), reconcile immediately upon completion via `reconcileProviderUsage` with exact `prompt_tokens + completion_tokens`, and cap retrieved RAG context to concise high-signal records (`850–1,150` tokens).

---

## 4. Streaming Prefix Sanitization Invariant

In `StreamingResponseSanitizer`:
- The opening prefix buffer stops accumulating once it encounters a sentence/line boundary (`/[.!?\n]/`) or reaches `84` characters.
- Any helper invoked inside `sanitizePartial` (such as `stripUngroundedBirthplaceClaims`) **must never call `.trim()` on the full string**, because trimming deletes the very trailing `\n` / `\n\n` separating a Markdown heading (`## Assessment\n\n`) from its body paragraph (`Below is...`), turning valid headings into fused strings (`## AssessmentBelow is...`).

---

## 5. Self-Check Lab Questions

1. *Why must privacy gates re-run inside `canUseCandidate` during automatic fallback rather than trusting the primary provider's eligibility decision?*  
   **Answer:** Groq holds owner approval for public personal knowledge, while Gemini and Workers AI keep public knowledge disabled by default. If Groq fails on a public RAG query, falling back to Gemini or Workers AI without re-evaluating per-provider privacy policy would leak personal context to an unapproved endpoint.
2. *What happens if a provider stream disconnects after the first visible token arrives?*  
   **Answer:** Mid-stream fallback is forbidden once `firstVisibleEmitted === true`; AyushLM flushes clean buffered text and emits an explicit `interrupted_stream` event rather than splicing two models into one corrupt reply.
