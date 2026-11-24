# Chapter 03 — LLM Fundamentals: Architecture, Parameters & Sampling Mathematics

## 1. Definition
A **Large Language Model (LLM)** is a deep neural network based on the Transformer architecture, parameterized by millions or billions of floating-point weights, trained on massive textual corpora using self-supervised next-token prediction objectives.

---

## 2. Model Specification: Qwen3 0.6B
The base model selected for AyushLM V1.0 is `qwen3:0.6b` (GGUF Q4_K_M).
Inspecting the model via `ollama show qwen3:0.6b` reveals:

| Attribute | Value | Description |
| :--- | :--- | :--- |
| **Architecture** | `qwen3` | Modern decoder-only transformer with RoPE and SwiGLU |
| **Model Tag** | `qwen3:0.6b` | Nominal marketing tag |
| **Reported Parameters** | **751.63M** | Exact total parameter count |
| **Quantization** | `Q4_K_M` | 4-bit medium k-quantization |
| **Context Window** | `40,960` | Hardware context limit |
| **Embedding Dimension ($d_{model}$)** | `1,024` | Hidden state vector size |
| **Vocabulary Size ($V$)** | `~151,643` | Multilingual BPE token set |
| **Disk Size** | `522 MB` | Quantized binary footprint |

---

## 3. Resolving the 0.6B vs 751.63M Parameter Discrepancy

Why does a "0.6B" model report 751.63M parameters?

In deep learning literature, researchers frequently distinguish between **backbone parameters** (transformer attention heads, feed-forward layers) and **embedding parameters** (token lookups).

### The Mathematical Breakdown:
1. **Token Embedding Matrix:**
   The embedding layer maps each integer token ID $t \in [0, V-1]$ to a vector of dimension $d_{model}$:
   $$\text{Params}_{\text{embed}} = V \times d_{model} = 151,643 \times 1,024 = 155,282,432 \approx 155.28\text{ M}$$
2. **Transformer Backbone:**
   Comprises 28 transformer decoder layers, each with multi-query attention, rotary positional embeddings, and feed-forward SwiGLU projection matrices:
   $$\text{Params}_{\text{backbone}} \approx 596.35\text{ M}$$
3. **Total Parameters:**
   $$\text{Total} = \text{Params}_{\text{backbone}} + \text{Params}_{\text{embed}} = 596.35\text{ M} + 155.28\text{ M} = \mathbf{751.63\text{ M}}$$

Thus, the nominal label "0.6B" refers to the non-embedding transformer parameters (~596M rounded to 0.6B), while the installed runtime reports the true total memory-allocated parameter count of **751.63M**.

---

## 4. Sampling Hyperparameters & Probability Scaling

### 4.1 Temperature ($T$)
Temperature controls the "sharpness" or "flatness" of the next-token probability distribution:
$$P(w_i) = \frac{\exp(z_i / T)}{\sum_j \exp(z_j / T)}$$
- For AyushLM, we configure $T = 0.3$. This scales down logit variance, ensuring the model overwhelmingly chooses the highest-probability, contextually grounded tokens.

### 4.2 Top-K Filtering
Restricts the sampling candidate pool to the top $K$ tokens with the highest probabilities ($K = 20$ in AyushLM).

### 4.3 Top-P (Nucleus) Sampling
Restricts sampling to the smallest subset of tokens whose cumulative probability exceeds $P$ ($P = 0.90$ in AyushLM).

### 4.4 Repetition Penalty
Multiplies the logits of previously generated tokens by a penalty scalar ($\gamma = 1.1$), discouraging loops and repetitive phrasing.

---

## 5. Relevant AyushLM Files
- [models/Modelfile](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/models/Modelfile) — Configuration for `temperature 0.3`, `num_ctx 2048`, `num_predict 192`.
