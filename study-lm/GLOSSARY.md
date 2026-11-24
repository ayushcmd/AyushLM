# Glossary of AI & Software Engineering Terms

This glossary provides exact, technical definitions for all key concepts, algorithms, and components used across **AyushLM**.

---

### A
- **Abstention:** The deliberate refusal of an LLM or AI agent to generate an answer when the required factual information is not present in its grounding context.
- **Attention (Self-Attention):** A mathematical mechanism in Transformers where each token in a sequence computes a weighted dot-product score against all other tokens, allowing the model to capture contextual dependencies regardless of distance.
- **Auto-Regressive Model:** A machine learning model that generates sequential outputs one step at a time, feeding previously generated tokens back into the input sequence as context for predicting the next token.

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
- **Fine-Tuning:** The process of taking a pre-trained language model and updating its weight parameters on a smaller, domain-specific dataset. Contrasts with RAG, which provides knowledge dynamically at inference time without modifying weights.
- **FTS5:** Full-Text Search version 5; a SQLite virtual table module providing BM25 ranking algorithms for lexical document search.

### G
- **GGUF (GPT-Generated Unified Format):** A binary file format developed by the llama.cpp team that stores model metadata, tensor names, shapes, and quantized weights in a single unified file.
- **Grounding:** The practice of binding an LLM's generative process to verifiable external facts (such as database records), preventing the model from hallucinating.

### H
- **Hallucination:** A phenomenon in LLMs where the model generates factually incorrect, fabricated, or unsupported statements while maintaining high linguistic confidence.
- **Hono:** An ultra-fast, lightweight web framework designed for edge runtimes (Cloudflare Workers, Deno, Bun) utilizing Web Standards APIs.

### I
- **Inference:** The process of running input data through a trained machine learning model to compute output predictions (text generation).

### K
- **K-Quantization:** Advanced quantization schemes (e.g., Q4_K_M) in `llama.cpp` that apply different quantization bit-widths across model layers depending on their sensitivity to precision loss.

### L
- **Latency (TTFT & TPS):** Key performance metrics in LLMs: **Time-To-First-Token (TTFT)** measures how long until generation begins; **Tokens-Per-Second (TPS)** measures output throughput.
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
- **Prepared Statement:** A pre-compiled SQL query with parameterized inputs, providing complete immunity against SQL injection vulnerabilities.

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
