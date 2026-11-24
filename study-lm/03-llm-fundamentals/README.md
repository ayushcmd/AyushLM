# Chapter 03 — LLM Fundamentals: Architecture, Parameters & Sampling Mathematics

## 1. Definition
A **Large Language Model (LLM)** is a deep neural network based on the Transformer architecture, parameterized by millions or billions of floating-point weights, trained on massive textual corpora using self-supervised next-token prediction objectives.

---

## 2. Model Specification: Qwen3 0.6B
The base model selected for AyushLM V1.0 is `qwen3:0.6b` (GGUF Q4_K_M).
Extracting the exact GGUF metadata via Ollama's `/api/show` endpoint confirms:

| Attribute | GGUF Key | Value | Description |
| :--- | :--- | :--- | :--- |
| **Architecture** | `general.architecture` | `qwen3` | Decoder-only transformer with RoPE and SwiGLU |
| **Size Label** | `general.size_label` | `0.6B` | Nominal size class designation |
| **Parameter Count** | `general.parameter_count`| **751,632,384** | Exact total parameter count in memory (~751.63M) |
| **Layers / Blocks** | `qwen3.block_count` | `28` | Number of decoder layers |
| **Hidden Dimension**| `qwen3.embedding_length` | `1,024` ($d_{model}$) | Hidden state vector dimension |
| **Feed Forward Dim**| `qwen3.feed_forward_length` | `3,072` ($d_{ff}$) | SwiGLU intermediate dimension |
| **Query Heads** | `qwen3.attention.head_count` | `16` ($H_q$) | Number of attention query heads |
| **KV Heads** | `qwen3.attention.head_count_kv` | `8` ($H_{kv}$) | Grouped Query Attention (GQA) factor 2:1 |
| **Head Dimension** | `qwen3.attention.key_length` | `128` | Per-head key/value dimension |
| **Context Window** | `qwen3.context_length` | `40,960` | Hardware context limit (configured to 2,048 in AyushLM) |
| **Quantization** | `general.file_type` / details | `Q4_K_M` | 4-bit medium k-quantization |
| **Disk Footprint** | File size | `522 MB` | Compressed binary size on disk |

---

## 3. Resolving the 0.6B vs 751.63M Parameter Count

Why does a model tagged as "0.6B" contain 751,632,384 parameters?

In deep learning literature and commercial model naming, release tags frequently classify models by their transformer backbone capacity, while runtime metadata reports every allocated tensor.

### The Exact Mathematical Breakdown:

1. **Decoder Layers ($L = 28$):**
   - **Feed-Forward Network (SwiGLU):** Uses 3 weight matrices per block (gate, up, down):
     $$\text{Params}_{\text{FFN}} = 3 \times d_{model} \times d_{ff} = 3 \times 1,024 \times 3,072 = 9,437,184$$
   - **Grouped Query Attention (GQA):**
     Query projection: $1,024 \times (16 \times 128) = 2,097,152$  
     Key projection: $1,024 \times (8 \times 128) = 1,048,576$  
     Value projection: $1,024 \times (8 \times 128) = 1,048,576$  
     Output projection: $(16 \times 128) \times 1,024 = 2,097,152$  
     $$\text{Params}_{\text{attn}} = 6,291,456$$
   - **Layer Normalizations & Head Norms:**
     Pre-attention and pre-FFN RMSNorms plus Q/K head norms:
     $$\text{Params}_{\text{norms}} \approx 2,048$$
   - **Per-Layer Total:** $9,437,184 + 6,291,456 + 2,048 = 15,730,688$  
   - **All 28 Layers Combined:**
     $$\text{Params}_{\text{backbone}} = 28 \times 15,730,688 = \mathbf{440,459,264}\text{ parameters} \approx 440.46\text{M}$$

2. **Embedding and Language Modeling Head:**
   - Qwen features an extensive multilingual vocabulary ($V \approx 151,936$ tokens).
   - In Qwen architectures, the input embedding matrix ($V \times d_{model}$) and the output language modeling head ($d_{model} \times V$) are untied (separate matrices):
     $$\text{Params}_{\text{embed}} = 151,936 \times 1,024 = 155,582,464$$
     $$\text{Params}_{\text{lm\_head}} = 151,936 \times 1,024 = 155,582,464$$
     $$\text{Params}_{\text{vocab\_tensors}} = 155.58\text{M} + 155.58\text{M} = \mathbf{311.16\text{M}}$$

3. **Total Parameter Sum:**
   $$\text{Total} = 440,459,264 + 311,164,928 + \text{final\_norm} \approx \mathbf{751,632,384}\text{ parameters}$$

The "0.6B" designation represents the nominal non-embedding transformer backbone size class, while 751.63M is the complete, true parameter count loaded into memory.

---

## 4. Sampling Hyperparameters & Probability Scaling

### 4.1 Temperature ($T$)
Temperature scales logits prior to the Softmax function:
$$P(w_i) = \frac{\exp(z_i / T)}{\sum_j \exp(z_j / T)}$$
- As $T \to 0$: Probabilities collapse toward a one-hot distribution (greedy argmax decoding).
- As $T \to \infty$: Logit differences disappear, flattening into a uniform distribution.
- AyushLM configuration: $T = 0.3$, concentrating probability on high-confidence tokens while preserving linguistic fluency.

### 4.2 Top-K Filtering
Restricts the sampling candidate pool to the top $K$ tokens with the highest probabilities ($K = 20$).

### 4.3 Top-P (Nucleus) Sampling
Selects the smallest set of tokens whose cumulative probability reaches threshold $P$ ($P = 0.90$).

### 4.4 Repetition Penalty
Applies a multiplicative penalty ($\gamma = 1.1$) to the logits of tokens already present in the output, preventing degenerate loops.

---

## 5. Critical Distinction of Evaluation Terminology
When evaluating AyushLM, we distinguish the following distinct metrics:
- **Unit test pass rate:** Code correctness of retrieval and prompt assembly functions against deterministic unit test assertions.
- **Live inference test pass rate:** Proportion of live queries where the model returned valid, non-error completions.
- **Factual accuracy:** Proportion of factual questions answered truthfully and accurately according to ground truth knowledge records.
- **Hallucination rate:** Proportion of responses containing fabricated, unsupported, or contradictory claims.
- **Groundedness:** Extent to which claims in the response are directly traceable to retrieved context records.
- **Abstention accuracy:** Proportion of unanswerable or out-of-scope questions where the system correctly abstains rather than inventing answers.
- **Authorization correctness:** Proportion of queries where scope enforcement strictly prevents unauthorized retrieval.
- **Response latency:** Empirical time distribution (mean, median, P95) from request dispatch to final token receipt.
