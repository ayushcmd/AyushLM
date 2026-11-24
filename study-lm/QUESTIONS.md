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
