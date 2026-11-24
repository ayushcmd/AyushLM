# Chapter 01 — AI & ML Fundamentals: Probabilistic Generation, Hallucination & Grounding

## 1. Definition
**Probabilistic Text Generation** is the computational process by which a machine learning model estimates a probability distribution over a vocabulary of tokens given an input sequence (the prompt), and iteratively samples subsequent tokens.

**Hallucination** is the generation of fluent, syntactically well-formed, but factually false or ungrounded assertions by a language model.

**Grounding** is the constraint of language model output to verifiable, authoritative external facts passed dynamically into its context window.

---

## 2. Problem It Solves
Language models possess vast linguistic fluency but lack an intrinsic concept of empirical truth. Grounding solves the unreliability of generative AI by pairing probabilistic fluency with deterministic factual retrieval.

---

## 3. Deep Dive: The Baseline Ayush Raj Hallucination Experiment
During Phase 0 baseline verification, we executed Experiment 2:
```text
Prompt: "Who is Ayush Raj? /no_think"
Result: The model hallucinated that Ayush Raj was a prominent AI researcher associated with Google who founded Google's AI lab.
```

### Why did this happen?
1. **Zero Prior in Pre-training Data:** The base model (Qwen3 0.6B) had never encountered personal information about Ayush Raj during its pre-training crawl of the public internet.
2. **Auto-regressive Priors:** The token sequence "Who is [Name]?" strongly activates biographical response patterns in the model's weights.
3. **Statistical Probability Matching:** In pre-training corpora, questions asking about figures in AI contexts are frequently answered with phrases like *"is a prominent AI researcher at Google"* or *"founded an AI laboratory"*.
4. **Greedy / Sampling Completion:** Without grounding context or explicit instructions to abstain, the model simply generated the most statistically plausible next tokens to complete the biographical template.

---

## 4. Parametric vs Non-Parametric Knowledge

```mermaid
flowchart LR
    subgraph Parametric["Parametric Knowledge"]
        Weights["Encoded in Model Weights\n(e.g., 751M parameters)"]
        Cost["Requires Retraining / Fine-Tuning"]
        Stale["Becomes Outdated Immediately"]
        Leaks["Susceptible to Jailbreak Extraction"]
    end

    subgraph NonParametric["Non-Parametric Knowledge (RAG)"]
        DB[("External Database (Cloudflare D1 / JSON)")]
        Instant["Updated Instantly via SQL"]
        Grounded["Verifiable Provenance & Sources"]
        Filtered["Filtered by Authorization Scopes"]
    end
```

---

## 5. Mathematical Foundation of Next-Token Prediction
Given a sequence of input tokens $x_{1}, x_{2}, \dots, x_{t}$, the language model computes the conditional probability of the next token $x_{t+1}$:
$$P(x_{t+1} \mid x_{1}, \dots, x_{t}) = \text{Softmax}(W_h h_t)$$
where:
- $h_t$ is the final hidden state vector output by the transformer block for position $t$.
- $W_h$ is the language modeling head projection matrix mapping hidden dimension $d_{model}$ to vocabulary size $V$.
- The output is a vector of unnormalized logits $z \in \mathbb{R}^V$.

The Softmax function normalizes logits into a valid probability distribution:
$$P(w_i) = \frac{\exp(z_i)}{\sum_{j=1}^{V} \exp(z_j)}$$

---

## 6. How AyushLM Prevents Hallucinations
1. **Strict System Prompt Instructions:** Directs the model to answer *only* from supplied factual records.
2. **Explicit Abstention Fallback:** Instructs the model: *"If facts are missing, say you do not have that information. Never guess personal details."*
3. **Contextual Gating:** If retrieval finds zero matching records, the gateway returns a deterministic fallback response without calling the LLM at all, saving compute and guaranteeing 100% truthfulness.

---

## 7. Relevant AyushLM Source Files
- [labs/chat.py](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/labs/chat.py) — Contains the keyword retrieval and fallback logic.
- [models/Modelfile](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/models/Modelfile) — Contains the anti-hallucination system prompt.
