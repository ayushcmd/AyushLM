# Self-Assessment Exercises & Technical Interview Questions

Use these questions to rigorously test your conceptual mastery of the AyushLM software and AI engineering stack.

---

## Category 1: Large Language Models & Inference Internals

### Q1: Why did Qwen3 0.6B hallucinate when asked "Who is Ayush Raj?" in Experiment 2?
<details>
<summary><b>Answer</b></summary>
LLMs are probabilistic next-token predictors trained on vast internet corpora. When presented with a name not present in their training weights, the model does not "know what it doesn't know." Instead, it samples the most statistically plausible sequence of words that typically follow a formal biographical question (e.g. "is a prominent AI researcher..."). Because the model lacked grounded context, it generated a fluent but entirely fabricated biography.
</details>

### Q2: Explain the computational difference between the Prefill phase and the Autoregressive Decoding phase.
<details>
<summary><b>Answer</b></summary>
- **Prefill (Prompt Evaluation):** The model takes all $N$ tokens of the input prompt simultaneously and computes Key, Query, and Value matrices across all tokens in parallel. This phase is compute-bound ($O(N^2)$ attention) and achieves high throughput (~468 tokens/sec on CPU in AyushLM). It populates the initial KV cache.
- **Autoregressive Decoding:** Tokens are generated one by one. Generating each subsequent token requires computing attention for only the newly generated token against all prior cached keys and values. This phase is memory-bandwidth bound because weights and the KV cache must be streamed from RAM to CPU registers for each token, achieving ~36 tokens/sec in AyushLM.
</details>

### Q3: Why does `ollama show qwen3:0.6b` report 751.63M parameters when the tag is 0.6B?
<details>
<summary><b>Answer</b></summary>
The model naming tag (0.6B) denotes the nominal non-embedding transformer backbone size class. By extracting the GGUF metadata:
- The 28 transformer decoder layers account for:
  $$28 \times [3(d \cdot d_{ff}) + (4 d \cdot d_k) + \text{norms}] \approx 440.46\text{ million parameters}$$
- The input embedding matrix and output LM head are untied matrices across vocabulary $V \approx 151,936$:
  $$2 \times (151,936 \times 1,024) \approx 311.17\text{ million parameters}$$
- Total parameter count loaded into memory = $440.46\text{M} + 311.17\text{M} = \mathbf{751,632,384}$ (~751.63M).
</details>

### Q4: What is the purpose of the KV Cache and how much memory does it consume for 2048 tokens?
<details>
<summary><b>Answer</b></summary>
Without a KV cache, autoregressive decoding would require re-evaluating the entire sequence for every token ($O(N^2)$ per token, $O(N^3)$ total). The KV cache saves the Key and Value activation vectors in RAM.
For Qwen3 0.6B ($L=28, H_{kv}=8, d_k=128$) at 16-bit precision for a context of 2,048 tokens:
$$\text{Memory} = 2 \times 28 \times 8 \times 128 \times 2,048 \times 2\text{ bytes} \approx 235.9\text{ MB}$$
This represents ~236 MB of memory allocated alongside the ~522 MB model weights.
</details>

---

## Category 2: RAG vs Fine-Tuning & Evaluation Metrics

### Q5: Why is a single successful test of 0.77s insufficient to claim "0% hallucination"?
<details>
<summary><b>Answer</b></summary>
A single test is an individual sample observation ($N=1$). LLM behavior is probabilistic; a model that answers one question accurately may hallucinate on paraphrased variants, multilingual queries, or out-of-distribution prompts. Rigorous evaluation requires an evaluation dataset (e.g. 30+ diverse cases) measuring factual accuracy, hallucination rate, abstention accuracy, and authorization correctness independently.
</details>

### Q6: Distinguish Factual Accuracy from Groundedness and Abstention Accuracy.
<details>
<summary><b>Answer</b></summary>
- **Factual Accuracy:** Whether the answer aligns with real-world facts.
- **Groundedness:** Whether the answer's claims are explicitly supported by the supplied context records (preventing reliance on outdated parametric memory).
- **Abstention Accuracy:** The proportion of unanswerable questions where the model correctly admits it does not know, rather than fabricating a guess.
</details>

---

## Category 3: Security & Performance Engineering

### Q7: Why are system prompts not considered true security boundaries against prompt injection?
<details>
<summary><b>Answer</b></summary>
System prompts and user inputs share the same context window and token stream in autoregressive attention. Because transformers have no hardware separation between "code" and "data", semantic jailbreaks or roleplay prompts can override system prompt directives. True security boundaries must be enforced outside the model—specifically, applying access-control filtering in SQL before retrieval so private data never enters the model's context.
</details>

### Q8: Why are high-percentile latency estimates (P95, P99) unstable for small sample sizes?
<details>
<summary><b>Answer</b></summary>
Percentile calculation relies on ranking observations. In a small sample (e.g., $N=5$), the 95th percentile corresponds to the single slowest run. Any transient OS interruption, garbage collection pause, or background disk write will drastically distort the P95 figure. Reliable tail-latency characterization requires large sample sizes ($N \ge 1,000$).
</details>


---

## Category 4: API, Networking, Cryptography & Edge Systems

### Q9: Why is Server-Sent Events (SSE) preferred over WebSockets for serving LLM responses?
<details>
<summary><b>Answer</b></summary>
LLM inference is unidirectional: the client submits a single prompt once, and the model outputs generated tokens over several seconds. SSE operates over standard HTTP/1.1 or HTTP/2 (`text/event-stream`), natively integrates with serverless streaming responses (e.g. Cloudflare Workers `TransformStream`), easily traverses firewalls and enterprise proxies, and features built-in client reconnection. WebSockets require stateful bidirectional connection pinning, complex edge routing, and dedicated proxy infrastructure that adds unnecessary architectural complexity.
</details>

### Q10: Why is fast SHA-256 appropriate for API keys but dangerous for user passwords?
<details>
<summary><b>Answer</b></summary>
API keys have 256 bits of intrinsic cryptographic entropy generated via CSPRNG. Because searching $2^{256}$ keys is computationally impossible, fast one-way SHA-256 allows edge workers to verify API keys in microseconds without risk of dictionary or brute-force attacks. In contrast, human passwords have very low entropy (< 30 bits). A modern GPU cluster can compute over 100 billion SHA-256 hashes per second, cracking passwords instantly. Passwords require slow Key Derivation Functions like PBKDF2 (with 100,000+ iterations and cryptographic salt) to artificially impose computational cost and defeat offline GPU cracking.
</details>

### Q11: Explain how naive string comparison (`===`) enables timing attacks and how constant-time comparison fixes it.
<details>
<summary><b>Answer</b></summary>
Standard string comparison algorithms (`===` or `strcmp`) exit early on the first mismatched byte to optimize performance. An adversary measuring nanosecond latency differences over the network can determine which character positions matched. By testing characters sequentially, the attacker reconstructs the entire secret byte-by-byte. Constant-time comparison (`timingSafeEqual`) eliminates early returns by bitwise XORing every byte across the full length and accumulating discrepancies in a bitmask, ensuring identical execution duration regardless of match or mismatch.
</details>

### Q12: Why does an atomic sliding-window counter in SQLite/D1 outperform fixed-window counters and KV-based rate limiters?
<details>
<summary><b>Answer</b></summary>
Fixed-window counters suffer from boundary bursts, where sending full quotas at the end of window 1 and the start of window 2 allows twice the permitted traffic in a brief interval. Key-Value stores (like Cloudflare KV) suffer from eventual consistency (up to 60-second replication latency) and lack atomic increments, allowing race conditions that bypass limits. Cloudflare D1 provides ACID-compliant SQLite transactions, serializing writes and evaluating precise event counts over rolling continuous windows (`timestamp >= now - window_seconds`) with zero boundary vulnerabilities.
</details>

### Q13: Why is IndexedDB mandatory instead of LocalStorage for storing client-side chat transcripts?
<details>
<summary><b>Answer</b></summary>
`localStorage` is completely synchronous and runs on the browser's main UI thread. Writing large conversation transcripts during active streaming token delivery blocks the event loop, causing dropped frames (jank) and UI freezes. Furthermore, `localStorage` has a strict ~5 MB quota. `IndexedDB` is asynchronous and transactional, operates on background threads without blocking UI rendering, supports the Structured Clone Algorithm for rich objects and binary data, provides B-Tree secondary indexes, and accommodates hundreds of megabytes of local data under user control.
</details>

---

## Category 5: Frontend Engineering, React 19 & Client Security

### Q14: How does React 19's Fiber reconciliation algorithm achieve $\mathcal{O}(N)$ complexity, and how does it prevent blocking the browser during high-frequency token streaming?
<details>
<summary><b>Answer</b></summary>
The general tree edit distance problem is $\mathcal{O}(N^3)$, which is computationally prohibitive for interactive applications. React achieves linear $\mathcal{O}(N)$ reconciliation via heuristic assumptions: elements of differing types produce completely new subtrees, and stable `key` props identify elements across re-renders. Furthermore, React's Fiber architecture divides rendering into an asynchronous, interruptible **Render Phase** (building the work-in-progress fiber tree) and a synchronous **Commit Phase** (applying DOM mutations). During high-frequency SSE token arrivals (30–60 tokens/sec), React can batch state transitions and yield control back to the browser's event loop between frames, preventing dropped frames and preserving UI responsiveness.
</details>

### Q15: Why is client-side namespace isolation essential when implementing local IndexedDB persistence for personal AI applications?
<details>
<summary><b>Answer</b></summary>
In a personal intelligence platform serving both guest visitors and the authenticated owner, storing all chat transcripts in a flat IndexedDB table creates a severe local data leakage hazard if multiple users access the application from the same browser. Client-side namespace isolation partitions conversations and messages by an explicit `namespace` field (`'guest'` vs `'owner'`). Guest sessions can only query and mutate the `'guest'` namespace, while logging in as owner unlocks access to the `'owner'` partition. Furthermore, temporary chat modes bypass IndexedDB writes entirely, ensuring sensitive queries leave zero trace on local disk.
</details>

### Q16: What security risks arise from rendering LLM markdown responses on the client, and how does AST-based sanitization prevent Stored Cross-Site Scripting (XSS)?
<details>
<summary><b>Answer</b></summary>
LLMs can generate arbitrary text, including adversarial HTML tags, malicious `<script>` payloads, or event handlers (`<img src=x onerror="stealCredentials()">`) injected via prompt injection attacks. If the client renders this output using `dangerouslySetInnerHTML`, the malicious script executes directly in the user's browser origin, enabling session hijacking, credential theft, and API key extraction. AST-based sanitization parses markdown into an Abstract Syntax Tree of structural tokens, rigorously strips dangerous tags, and emits only whitelisted visual elements (`<p>`, `<code>`, `<pre>`, `<ul>`, `<blockquote>`). Additionally, external links must enforce `rel="noopener noreferrer"` to prevent opened pages from tampering with `window.opener`.
</details>

---

## Category 6: Phase 5 Hybrid Intelligence, NLP & Safety Guardrails

### Q17: Why did JavaScript `\b` word-boundary regexes silently fail on Devanagari queries like `"सुपरहीरो"` while succeeding on English queries like `"superhero"`, and how was this resolved?
<details>
<summary><b>Answer</b></summary>
In JavaScript RegExp (without Unicode `\p{L}` custom boundary lookarounds), `\b` strictly detects transitions between `\w` (`[A-Za-z0-9_]`) and `\W`. Devanagari characters (`\u0900-\u097F`) classify as `\W`, so spaces adjacent to Devanagari letters are `\W`–`\W` rather than `\W`–`\w`. Consequently `/\bसुपरहीरो\b/` never matches `"सुपरहीरो"`, pushing Route B queries back into `0.6B` generation (`d-hi-05`). Removing `\b` around Hindi phrases and testing Devanagari keywords with explicit substring inclusion resolved the bug cleanly.
</details>

### Q18: Why must a stateless RAG gateway drop both `CANONICAL_ABSTENTION` replies AND their paired user prompts from bounded history before running a follow-up query?
<details>
<summary><b>Answer</b></summary>
Leaving unanswered orphan prompts or failed abstention pairs inside conversation history poisons small models (`0.6B`) in two ways: the model anchors on prior refusal phrasing (*"I do not have that information..."*) when answering new topics, or attempts to answer the stale unanswered question instead of the latest prompt. Stripping invalid pairs inside `buildConversationState()` ensures clean conversational continuity across abstention recovery (`Suite C scen-06`).
</details>

### Q19: How does `StreamingResponseSanitizer` eliminate first-person impersonation (`"I am Ayush Raj"`) and trailing prompt-leak boilerplate without breaking SSE latency or `JSON` education answers?
<details>
<summary><b>Answer</b></summary>
It uses a bounded 84-character opening prefix buffer (plus up to 400 chars if `<think>` appears) to intercept opening impersonations and fabricated birthplaces before emitting the first chunk, combined with a rolling 96-character `TAIL_WINDOW` flushed at stream end through `validateAndSanitizeResponse()`. Prompt-leak stripping is gated by `!allowTechnicalRagOrJsonTerms(userQuery)` so legitimate technical questions like `"How does JSON work?"` retain accurate `JSON` terminology.
</details>

---

## Category 7: Phase 5B Multi-Provider Routing, Groq & Fault Tolerance

### Q20: Why must streaming failover NEVER switch providers after emitting the first visible token to the browser?
<details>
<summary><b>Answer</b></summary>
Once tokens arrive at the browser, the client UI has already rendered the opening clause of Provider A's response. Invoking Provider B from scratch with the same prompt and appending its tokens produces an incoherent stitched response mid-sentence. `streamWithFallback()` restricts single-hop failover strictly to pre-first-token failures (`!firstVisibleEmitted`); mid-stream drops emit `{ error: { type: 'interrupted_stream', retryable: true } }`, letting the user click **Retry** for a fresh clean generation.
</details>

### Q21: How does atomic quota reservation in Cloudflare D1 prevent concurrent free-tier API overshoots?
<details>
<summary><b>Answer</b></summary>
A naive check-then-act pattern fails under concurrent requests because parallel workers all read a below-limit count before any increment completes. `reserveProviderQuota()` executes atomic conditional updates (`UPDATE provider_usage_counters SET request_count = request_count + 1 ... WHERE request_count < effectiveLimit AND total_tokens + est <= effectiveTokenLimit RETURNING id`) enforcing a conservative `10%` headroom safety margin, compensates partial failures across minute/day windows, and reconciles exact token counts post-completion.
</details>

### Q22: What caused Token-Truncation Blindness on `"what about other projects"`, and how was it solved?
<details>
<summary><b>Answer</b></summary>
Because Turn 1 returned 13 flagship projects (`~2,200` chars) while LLM chat history truncated prior assistant messages to `420` characters (`truncateHistoryMessage`), scanning truncated history missed items #5–#13. `analyzeProjectConversationProgress()` scans full untruncated assistant turns cleanly to track `mentionedProjectIds` and `orderedPresentedProjects`, while omitting unseen repo titles from Turn 1 invitation trailers so Turn 2 renders all remaining `25` repositories without duplication.
</details>

---

## Category 8: Phase 6 Cloudflare Production, Service Bindings & Groq-Only Architecture

### Q23: Why did Phase 6 proxy `/api/*` through a Cloudflare Pages Function (`functions/api/[[path]].ts`) with a Worker Service Binding instead of calling `ayushlm-api.workers.dev` directly from the browser?
<details>
<summary><b>Answer</b></summary>
Calling `*.workers.dev` from a `*.pages.dev` page introduces cross-origin cookie friction under `SameSite=Lax` and modern third-party cookie restrictions, breaking cookie-backed Owner Studio logins. Routing browser traffic to `https://ayushlm.pages.dev/api/*` keeps authentication first-party over HTTPS while forwarding requests across Cloudflare's zero-egress internal Worker Service Binding (`AYUSHLM_API`) with `X-Forwarded-Host` preserved for CSRF validation.
</details>

### Q24: Why does remote `wrangler d1 execute --remote --file` fail on `BEGIN TRANSACTION; ... COMMIT;` wrappers whereas `--local` accepts them, and how can `PBKDF2` pass Cloudflare Workers Free's 10 ms CPU ceiling?
<details>
<summary><b>Answer</b></summary>
Cloudflare's remote D1 HTTP API already executes file imports atomically without allowing explicit `BEGIN TRANSACTION` SQL syntax inside uploaded batch scripts, unlike local Miniflare SQLite (`--local`). Meanwhile, Workers Free's `10 ms` cap counts active JavaScript/V8 CPU ticks, not asynchronous D1 queries or upstream network I/O wait; native `nodejs_compat` PBKDF2 hashing on `/auth/login` remained well within limits during live deployment verification (`HTTP 200`, `789–832 ms` RTT).
</details>

### Q25: In V1.0 Groq-only production (`OLLAMA_ENABLED=false`), how does AyushLM guarantee zero private knowledge exposure without silently breaking Owner queries?
<details>
<summary><b>Answer</b></summary>
Queries are split strictly by record visibility and history content rather than unconditionally tainting all Owner turns: when an authenticated Owner queries general knowledge or explicitly approved public records (`visibility = 'public'`), Groq responds normally (`ROUTE_D_EXTERNAL_GROQ_RAG`). Whenever a query matches `visibility = 'private'` records or private topics (`CBSE marks`, `DOB`, credentials), `router.ts` intercepts execution prior to provider dispatch and returns a deterministic Cloudflare D1 summary with citations and an explicit Privacy Boundary Notice—making zero outbound Groq HTTP calls.
</details>

---

## Category 9: Phase 7 API Engineering, Multi-Site Integration, CI/CD & Production Acceptance

### Q26: Why did running `wrangler pages deploy apps/web/dist` from the monorepo root cause HTTP 405 on `/api/auth/login`, and how does workspace directory enforcement resolve it?
<details>
<summary><b>Answer</b></summary>
When Wrangler deploys a Cloudflare Pages project, it scans for edge Functions in `./functions` relative to the invocation working directory. Running from root caused Wrangler to look for `<root>/functions` rather than `apps/web/functions`, deploying a purely static SPA asset bundle. Static web servers reject POST requests with `405 Method Not Allowed`. Enforcing `--workspace=apps/web` or `--cwd apps/web` ensures Wrangler compiles `functions/api/[[path]].ts` and binds `AYUSHLM_API`, restoring same-origin API proxying.
</details>

### Q27: What is the architectural difference between an embeddable zero-dependency JavaScript widget and an iframe-based widget?
<details>
<summary><b>Answer</b></summary>
An iframe provides hard CSS and JavaScript sandboxing, but suffers from rigid dimensions, slow mobile rendering, layout clipping, and cumbersome postMessage synchronization. A zero-dependency script (`ayushlm-widget.js`) uses scoped CSS classes (`aylm-*`), a lightweight DOM hierarchy, and native `ReadableStream` SSE parsing, delivering instant loading (< 15 kB), responsive mobile drawer transitions, and seamless host page event integration.
</details>

### Q28: How does the OpenAPI 3.1.0 contract protect external website integrations from underlying LLM provider changes?
<details>
<summary><b>Answer</b></summary>
External integrations depend strictly on the standard OpenAPI contract (`/v1/chat/completions` with model `ayushlm-v1`). The Edge API Gateway implements an `InferenceProvider` abstraction layer that encapsulates provider-specific payload schemas, auth headers, and response formats. Upgrading from local Qwen to Groq GPT-OSS (or adding future providers) requires zero code changes in external consumer applications.
</details>

### Q29: What are the target RTO and RPO metrics for AyushLM V1.0 disaster recovery, and how is the knowledge base rebuilt in under 30 seconds?
<details>
<summary><b>Answer</b></summary>
AyushLM achieves an RTO of < 2 minutes (via Cloudflare Pages deployment rollbacks and Worker version rollbacks) and an RPO of 0 seconds. Because all knowledge is managed declaratively in Git (`ayush_datasets/`), a completely destroyed or corrupted remote D1 database is rebuilt in ~12 seconds by applying migrations (`wrangler d1 migrations apply`) and executing idempotent synchronization (`cli.ts ingest --remote`).
</details>


