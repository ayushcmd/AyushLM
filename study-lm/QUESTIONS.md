# Self-Assessment Exercises & Technical Interview Questions

Use these questions to rigorously test your conceptual mastery of the AyushLM software and AI engineering stack.

---

## Category 1: Large Language Models & Inference Internals

### Q1: Why did Qwen3 0.6B hallucinate when asked "Who is Ayush Raj?" in Experiment 2?
<details>
<summary><b>Answer</b></summary>
LLMs are probabilistic next-token predictors trained on vast internet corpora. When presented with a name not present in their training weights, the model does not "know what it doesn't know." Instead, it samples the most statistically plausible sequence of words that typically follow a formal biographical question (e.g. "is a prominent AI researcher..."). Because the model lacked grounded context, it generated a fluent but entirely fabricated biography.
</details>

### Q2: Explain the mathematical impact of Temperature on the Softmax distribution. What happens as $T \to 0$ and $T \to \infty$?
<details>
<summary><b>Answer</b></summary>
The scaled softmax equation is:
$$P(w_i) = \frac{\exp(z_i / T)}{\sum_j \exp(z_j / T)}$$
- As $T \to 0$, the ratio between the largest logit and all other logits approaches infinity. The probability distribution collapses into a one-hot vector (argmax / greedy decoding), making generation completely deterministic.
- As $T \to \infty$, $z_i / T \to 0$, so $\exp(z_i / T) \to 1$ for all tokens. The probability distribution becomes completely uniform, resulting in maximum randomness and gibberish.
- For AyushLM, we set $T = 0.3$ to favor high-confidence, factual tokens while retaining natural phrasing.
</details>

### Q3: Why does `ollama show qwen3:0.6b` report 751.63M parameters when the tag is 0.6B?
<details>
<summary><b>Answer</b></summary>
Model naming conventions (like 0.6B) typically count only the transformer backbone parameters (attention layers, feed-forward networks). However, Qwen3 features a very large vocabulary ($V = 151,643$) to support multilingual tokenization. The token embedding matrix has dimensions $V \times d_{model} = 151,643 \times 1,024 \approx 155.28\text{ million}$ parameters. Adding ~596.35M backbone parameters to the ~155.28M embedding parameters equals exactly 751.63M total parameters.
</details>

---

## Category 2: RAG vs Fine-Tuning

### Q4: Why is RAG preferred over Fine-Tuning for a personal knowledge assistant?
<details>
<summary><b>Answer</b></summary>
1. **Dynamic Updates:** Personal information changes frequently (e.g. daily routine, new projects). In RAG, updating a database record takes immediate effect; in fine-tuning, you must retrain, export, quantize, and redeploy the model.
2. **Access Control & Privacy:** With RAG, we can filter out private records at the SQL level (`WHERE visibility = 'public'`) before the model ever sees them. With fine-tuning, private facts baked into weights can be extracted through jailbreaks.
3. **Auditability & Grounding:** RAG provides source attribution (record IDs); fine-tuned models generate text with no provenance.
4. **Compute Cost:** RAG uses cheap edge databases (Cloudflare D1); fine-tuning requires expensive GPU compute.
</details>

---

## Category 3: Edge Architecture & Security

### Q5: Why store the SHA-256 hash of API keys in Cloudflare D1 instead of plaintext?
<details>
<summary><b>Answer</b></summary>
Storing plaintext API keys is a major security vulnerability. If the database is compromised, an attacker obtains every active credential. By computing `SHA-256(key)` and storing only the one-way cryptographic hash, an attacker possessing the database cannot recover the plaintext keys. At request time, the gateway hashes the incoming bearer token and compares hashes in constant time.
</details>

### Q6: How does Cloud Run achieve scale-to-zero, and what is the trade-off?
<details>
<summary><b>Answer</b></summary>
Cloud Run monitors incoming HTTP requests. When no requests arrive within the container idle timeout, Cloud Run terminates the container instance (`min_instances = 0`), dropping compute costs to zero. The trade-off is **cold-start latency**: the next incoming request must wait ~8–12 seconds while Cloud Run schedules a worker, pulls the container image, initializes the runtime, and loads the model into memory.
</details>
