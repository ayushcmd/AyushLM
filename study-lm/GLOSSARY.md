# Glossary of AI & Software Engineering Terms

This glossary provides exact, technical definitions for all key concepts, algorithms, and components used across **AyushLM**.

---

### A
- **Abstention:** The deliberate refusal of an LLM or AI agent to generate an answer when the required factual information is not present in its grounding context.
- **Abstention Accuracy:** The proportion of queries about unknown, missing, or out-of-scope topics where the system correctly abstains rather than fabricating an answer.
- **Attention (Self-Attention):** A mathematical mechanism in Transformers where each token in a sequence computes a weighted dot-product score against all other tokens, allowing the model to capture contextual dependencies regardless of distance.
- **Authorization Correctness:** The rate at which the system's access-control filters prevent unauthorized or private records from leaking into unauthorized (public) query scopes. Target: 100%.
- **Auto-Regressive Model / Decoding:** The sequential token-by-token generation process where the model predicts the single next token, appends it to the KV cache, and feeds it back into the forward pass.

### B
- **B-Tree:** A self-balancing tree data structure used in SQLite and Cloudflare D1 to maintain sorted data and provide logarithmic time complexity ($O(\log n)$) for searches, insertions, and deletions.
- **Beam Search:** A heuristic search algorithm that explores a graph by expanding the most promising nodes in a limited set (beam width), contrasting with greedy single-token sampling.

### C
- **Cloudflare D1:** A serverless, globally distributed relational database built on SQLite, querying through Cloudflare Workers using prepared SQL statements.
- **Cloudflare Workers:** A serverless execution environment based on Google Chrome's V8 engine isolates rather than traditional Docker containers, providing ultra-low cold starts (< 5ms).
- **Cold Start:** The delay incurred when a serverless compute instance (such as Google Cloud Run or a Lambda function) initializes from an idle state of zero instances to handle a new incoming request.
- **Context Window:** The maximum number of tokens (prompt + output) that an LLM can process simultaneously in a single forward inference pass (e.g., 2,048 tokens in AyushLM).

### E
- **Embedding:** A dense vector of floating-point numbers representing semantic meaning of a word, token, or document in high-dimensional space.
- **Epoch:** One complete pass of the training dataset through the machine learning algorithm during model training.

### F
- **Factual Accuracy:** The proportion of answerable factual questions correctly answered according to ground truth knowledge records.
- **Fine-Tuning:** The process of taking a pre-trained language model and updating its weight parameters on a smaller, domain-specific dataset. Contrasts with RAG, which provides knowledge dynamically at inference time without modifying weights.
- **FTS5:** Full-Text Search version 5; a SQLite virtual table module providing BM25 ranking algorithms for lexical document search.

### G
- **GGUF (GPT-Generated Unified Format):** A binary file format developed by the llama.cpp team that stores model metadata, tensor names, shapes, and quantized weights in a single unified file.
- **Groundedness:** The extent to which claims made in a generated response are directly verifiable and supported by the retrieved context records.
- **Grounding:** The practice of binding an LLM's generative process to verifiable external facts (such as database records), preventing the model from hallucinating.

### H
- **Hallucination:** A phenomenon in LLMs where the model generates factually incorrect, fabricated, or unsupported statements while maintaining high linguistic confidence.
- **Hallucination Rate:** The proportion of responses in an evaluation suite containing fabricated, unsupported, or contradictory claims.
- **Hono:** An ultra-fast, lightweight web framework designed for edge runtimes (Cloudflare Workers, Deno, Bun) utilizing Web Standards APIs.

### I
- **Indirect Prompt Injection:** An adversarial technique where attack instructions are placed inside third-party data processed by an LLM, attempting to hijack the execution flow.
- **Inference:** The process of running input data through a trained machine learning model to compute output predictions (text generation).

### K
- **K-Quantization:** Advanced quantization schemes (e.g., Q4_K_M) in `llama.cpp` that apply different quantization bit-widths across model layers depending on their sensitivity to precision loss.
- **KV Cache:** A memory buffer that stores Key and Value activation vectors across transformer attention layers, preventing quadratic recomputation during autoregressive generation.

### L
- **Latency (TTFT & TPS):** Key performance metrics in LLMs: **Time-To-First-Token (TTFT)** measures how long until streaming begins; **Tokens-Per-Second (TPS)** measures generation throughput.
- **Linear Interpolation of Nearest Ranks:** A robust mathematical method for estimating percentiles ($P_{95}$, $P_{99}$) on continuous numeric distributions.
- **llama.cpp:** A minimalist C/C++ inference runtime for LLMs developed by Georgi Gerganov, highly optimized for CPU execution using SIMD instructions.
- **Logits:** The unnormalized real-valued vector outputs produced by the final linear layer of an LLM before being transformed into probabilities via the Softmax function.
- **LoRA (Low-Rank Adaptation):** A parameter-efficient fine-tuning technique that freezes pre-trained model weights and injects trainable rank decomposition matrices into transformer layers.

### N
- **Nucleus Sampling (Top-p):** A sampling strategy that pools the smallest set of tokens whose cumulative probability exceeds threshold $p$, discarding the long tail of low-probability words.

### O
- **Ollama:** An open-source tool that wraps `llama.cpp` to provide a user-friendly CLI, local model management, Modelfile compilation, and REST API endpoints.

### P
- **Parametric Knowledge:** Information encoded directly into the billions of numerical weights of an LLM during pre-training or fine-tuning. Hard to update and prone to outdatedness.
- **Non-Parametric Knowledge:** Information retrieved dynamically from an external data store (database, files) at runtime and passed into the context window. Easily editable and auditable.
- **Prefill (Prompt Evaluation):** The initial parallel matrix multiplication pass of an LLM that processes all prompt tokens at once and populates the initial KV cache.
- **Prepared Statement:** A pre-compiled SQL query with parameterized inputs, providing complete immunity against SQL injection vulnerabilities.
- **Prompt Injection:** An attack where user input attempts to override system instructions or extract sensitive data from the prompt or context.

### Q
- **Quantization:** The technique of reducing the numerical precision of model weights (e.g. from 16-bit floating point FP16 to 4-bit integers INT4) to dramatically reduce memory footprint and increase inference speed.

### R
- **RAG (Retrieval-Augmented Generation):** An AI architectural pattern that retrieves relevant documents from an external store based on user query, injects them into the prompt, and directs the model to synthesize the final answer.
- **Rate Limiting:** Network control mechanism that restricts the number of requests an API key or IP address can submit within a designated time window.
- **Rotary Position Embedding (RoPE):** A relative positional encoding mechanism used in modern architectures like Qwen3 that rotates query and key vectors in complex space.

### S
- **Scale-to-Zero:** A serverless cloud capability where compute instances automatically de-allocate and terminate when idle, reducing idle operating cost to exactly $0.00.
- **Softmax:** A mathematical function that converts a $K$-dimensional vector of arbitrary real numbers (logits) into a probability distribution summing to 1.0.

### T
- **Temperature:** A hyperparameter scaling the logits before Softmax; higher temperature increases output diversity, while lower temperature concentrates probability on the top tokens.
- **Top-K Sampling:** A sampling method that filters the next-token probability distribution to only the $K$ most probable tokens before sampling.
- **Token:** The fundamental unit of text processed by an LLM; roughly equivalent to 3/4 of an English word (e.g. characters, subwords, or punctuation).
- **B-Tree Indexing:** A self-balancing search tree data structure utilized by relational storage engines (such as SQLite) that provides $\mathcal{O}(\log N)$ logarithmic time complexity for record lookups, range scans, and exact-key retrieval.
- **Cloudflare D1:** A serverless, globally distributed relational database built upon SQLite, executing transactional queries at edge nodes with zero egress network cost.
- **Content Hashing:** The generation of a deterministic cryptographic digest (such as SHA-256) over raw text or chunk content to detect modifications, prevent redundant database writes, and maintain sync state.
- **Delimiter Injection Defense:** A prompt-hardening technique that wraps untrusted input or retrieved context inside explicit structural boundary delimiters (e.g., `<verified_knowledge_context>`), explicitly instructing the LLM to treat enclosed data as passive facts rather than executable commands.
- **Deterministic Abstention:** A programmatic safety mechanism that immediately returns a standardized refusal message (e.g., *"I do not have that information about Ayush Raj yet."*) upon detecting missing knowledge or unauthorized scope, without invoking LLM inference.
- **Global Subject Anchor:** A query token referring universally to the persona of a single-subject knowledge base (e.g. "Ayush", "Raj"), which matches all records indiscriminately and requires topical filtering to avoid spurious retrieval.
- **Heading-Aware Chunking:** A document partitioning strategy that segments structured Markdown documents along hierarchical heading boundaries (H1, H2, H3), preserving tabular structures, heading paths, and atomic semantic units intact.
- **NFKC (Normalization Form KC):** A Unicode normalization standard that applies compatibility decomposition followed by canonical composition, standardizing phonetic characters, ligatures, and punctuation across diverse scripts.
- **Topical Discrimination Filter:** An information retrieval rule requiring that at least one topic-specific token match a record's attributes before general subject-anchor alias points are granted, preventing false-positive record retrievals.
- **V8 Isolate:** A lightweight, secure execution sandbox provided by Google's V8 JavaScript engine that instantiates in $< 5$ ms and runs within shared OS processes with minimal memory overhead ($\approx 5$ MB).
- **Zod:** A TypeScript-first data modeling and runtime schema validation library that dynamically validates un-typed inputs while inferring static TypeScript types without definition duplication.
