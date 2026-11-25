# Chapter 06 — Model Inference: The Complete Forward Pass Lifecycle

## 1. Definition
**Model Inference** is the phase in which a trained deep neural network processes novel input data (the prompt) through a forward pass of its weights and activation functions to generate output predictions (tokens) without computing gradients or updating parameters.

---

## 2. Problem It Solves
Pre-trained model weights are static representations of language distributions. Inference runtimes (such as Ollama and `llama.cpp`) execute these mathematical tensor operations efficiently on target hardware (CPU or GPU), translating abstract matrix multiplications into conversational text.

---

## 3. Why It Exists
Inference bridges model weights and application logic. It handles memory mapping (`mmap`), tokenization, KV cache management, and token sampling under strict latency and memory constraints.

---

## 4. Why We Use It in AyushLM
AyushLM uses Ollama locally and `llama.cpp` on Google Cloud Run to execute CPU-based inference on `qwen3:0.6b` (Q4_K_M). Understanding inference mechanics allows us to minimize cold-start latency, eliminate reasoning token overhead (`think: false`), and budget context windows effectively.

---

## 5. The End-to-End Inference Lifecycle

```mermaid
flowchart TD
    Prompt["1. User Prompt & Context\n'Who is Ayush Raj?'"] --> Tokenize["2. Tokenization (BPE)\nTokens: [1024, 3821, 991]"]
    Tokenize --> Prefill["3. Prompt Processing (Prefill Phase)\nParallel computation of Q, K, V\nKV Cache populated"]
    Prefill --> Logits["4. Final Layer Projection\nLogits vector z in R^V (V = 151,936)"]
    Logits --> Sample["5. Sampling & Scaling\nLogits / Temperature (T=0.3)\nSoftmax -> Top-K / Top-P"]
    Sample --> TokenOut["6. Sampled Next Token t_{next}"]
    TokenOut --> DecodeCheck{"Is t_{next} EOS token?"}
    DecodeCheck -->|No| DecodeLoop["7. Autoregressive Decoding\nAppend t_{next} to KV cache\nCompute single next token"]
    DecodeLoop --> Logits
    DecodeCheck -->|Yes| Finish["8. Completion Stream Closed"]
```

---

## 6. Mathematical Foundations of Inference

### 6.1 Prefill vs Autoregressive Decoding
Inference has two computationally distinct phases:
1. **Prefill (Prompt Evaluation):**
   The prompt tokens $x_1, \dots, x_N$ are processed simultaneously in parallel matrix multiplications:
   $$\text{Complexity} = O(N^2 \cdot d) \quad \text{Compute-bound}$$
   In AyushLM, prompt processing throughput reaches **~468.9 tokens/sec** on CPU.
2. **Autoregressive Decoding:**
   Tokens are generated sequentially one at a time. To generate token $t+1$, the model passes the single previous token and queries the cached Key/Value vectors of prior tokens:
   $$\text{Complexity} = O(N \cdot d) \quad \text{Memory-bandwidth bound}$$
   In AyushLM, generation throughput reaches **~36.1 tokens/sec** on CPU.

### 6.2 The KV Cache
Without a Key-Value (KV) cache, every new token would require recomputing attention over all prior tokens ($O(N^2)$ per token, $O(N^3)$ total).
The KV cache stores the $K$ and $V$ activation vectors in RAM across attention layers:
$$\text{Memory}_{\text{KV}} = 2 \times L \times H_{kv} \times d_k \times \text{tokens} \times \text{bytes\_per\_val}$$
For Qwen3 0.6B ($L=28, H_{kv}=8, d_k=128$) at FP16 (2 bytes) for $2,048$ tokens:
$$\text{Memory}_{\text{KV}} = 2 \times 28 \times 8 \times 128 \times 2,048 \times 2 = 235,929,600\text{ bytes} \approx \mathbf{235.9\text{ MB}}$$
This modest KV cache size allows AyushLM to fit comfortably in < 1.0 GB total RAM.

### 6.3 Softmax and Logit Temperature Scaling
Unnormalized logits $z_i$ are scaled by temperature $T$:
$$P(w_i) = \frac{\exp(z_i / T)}{\sum_{j=1}^{V} \exp(z_j / T)}$$
- Low $T$ ($0.1 - 0.3$): High determinism, concentrates mass on top tokens.
- High $T$ ($0.7 - 1.2$): High diversity, elevates probability of less frequent tokens.

---

## 7. Thinking Mode Control & Token Overhead
Qwen3 introduces reasoning capabilities (`thinking: true` default in Ollama).
When thinking is active, the model generates internal chain-of-thought tokens inside `<think>...</think>` tags before emitting the final response.
- **Empirical Impact:** Thinking mode consumes 50–200 extra output tokens, increasing generation latency by 2–6 seconds per request.
- **Engineering Fix in AyushLM:** Passing `"think": false` in the Ollama API payload deterministically bypasses the thinking loop, reducing warm latency from > 4.5s down to **~0.7s - 1.4s**.

---

## 8. Streaming vs Unary (Buffered) Inference
- **Unary:** Server buffers all generated tokens until the end-of-sequence (EOS) token is reached, returning a single JSON response.
  $$\text{User-Perceived Latency} = \text{TTFT} + (\text{Tokens} \times \text{Time\_per\_token})$$
- **Streaming (Server-Sent Events / NDJSON):** Tokens are transmitted over HTTP as soon as sampled.
  $$\text{User-Perceived Latency} = \text{TTFT} \approx \mathbf{0.18\text{ seconds}}$$
  Streaming delivers immediate perceived responsiveness even on CPU hardware.

---

## 9. Relevant AyushLM Files & Phase 5 Profiling
- [`prompt.ts`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/prompt.ts) & [`ollama.ts`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/inference/ollama.ts) — Tuned `temperature: 0.2`, `top_k: 20`, `top_p: 0.9`, `repeat_penalty: 1.1`, `think: false`, `contextLength: 2048`.
- Warm direct Ollama telemetry (`phase5_temp_benchmark.json`): `load_duration` `0.0119s–0.0120s`, prompt prefill `3,675–4,157 tok/s`, decode `31.89–34.27 tok/s`, streaming TTFT `1.34s–1.62s` (vs `22.9–73.7ms` on Route A/B).
- [labs/chat.py](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/labs/chat.py) — Unary inference client with `"think": false`.
- [labs/evaluation/benchmark.py](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/labs/evaluation/benchmark.py) — Streaming TTFT and unary latency benchmarking.
