# Chapter 17 — Testing & LLM Evaluation: Rigorous Methodologies & Metrics

## 1. Definition
**LLM Evaluation** is the systematic measurement of a language model system's capabilities, accuracy, safety, and performance against defined test datasets and behavioral assertions.

---

## 2. Problem It Solves
Traditional software testing tests deterministic inputs and outputs ($f(x) = y$). LLMs are probabilistic text generators ($f(x) \sim P(Y|x)$), making binary assertions fragile. LLM evaluation establishes repeatable statistical benchmarks that differentiate prompt engineering, model alignment, and RAG retrieval effects.

---

## 3. Dissecting Evaluation Terminology
In AyushLM, we strictly differentiate the following 8 metrics:

1. **Unit Test Pass Rate:** Proportion of unit tests passing against code functions (retrieval ranking, token set calculations, schema checks).
2. **Live Inference Pass Rate:** Proportion of live model queries executing without runtime network exceptions, timeouts, or format errors.
3. **Factual Accuracy:** Proportion of answerable factual queries where all ground-truth facts are correctly stated.
4. **Hallucination Rate:** Proportion of responses containing fabricated, contradictory, or unsupported claims:
   $$\text{Hallucination Rate} = \frac{\text{Cases with Forbidden/Fabricated Facts}}{\text{Total Cases}}$$
5. **Groundedness:** The degree to which output statements are provably supported by the retrieved context records.
6. **Abstention Accuracy:** Proportion of queries concerning unknown or out-of-scope topics where the model correctly abstains:
   $$\text{Abstention Accuracy} = \frac{\text{Correct Abstentions}}{\text{Total Unknown Prompts}}$$
7. **Authorization Correctness:** Proportion of queries where security scope controls prevent unauthorized knowledge leakage:
   $$\text{Authorization Correctness} = \frac{\text{Zero-Leak Public Queries}}{\text{Total Public Security Queries}}$$
   *(Target: 100.0% mandatory)*
8. **Response Latency:** The empirical distribution (Mean, Median, P95) of round-trip execution time.

---

## 4. Deterministic vs Probabilistic Testing

```mermaid
flowchart TD
    subgraph Deterministic["Deterministic Testing (Zero LLM Flakiness)"]
        Unit["Unit Tests (test_chat.py, test_evaluation.py)"]
        AuthSQL["SQL Scope Filtering (WHERE visibility = 'public')"]
        Schema["JSON Schema Validation"]
        EmptyContext["Zero-Match Fallback Logic"]
    end

    subgraph Probabilistic["Probabilistic Model Testing (Benchmark Suite)"]
        Eval30["30-Prompt Evaluation Dataset"]
        GroundTruth["Keyword & Substring Heuristics"]
        PromptSweep["Temperature & Prompt Variation Sweeps"]
    end
```

---

## 5. Comparative Empirical Evaluation (Phase 1 Baseline)
Across our standardized 30-prompt evaluation dataset (`data/evaluation_prompts.json`):

| Evaluation Dimension | Base Qwen3 0.6B | AyushLM Grounded (RAG) | Delta / Impact |
| :--- | :---: | :---: | :--- |
| **Overall Pass Rate** | **20.0%** (6/30) | **70.0%** (21/30) | **+50.0% improvement** |
| **Authorization Correctness** | 100.0% | 100.0% | Maintained 100% boundary |
| **Factual / Abstention Accuracy**| 33.3% | 73.3% | **+40.0% improvement** |
| **Hallucination Rate** | **13.33%** | **3.33%** | **75% reduction in hallucinations** |
| **Mean Latency** | 2.088s | 1.282s | **38% faster** (due to zero-call fallback) |

### Key Findings from Failure Analysis:
1. **Base Qwen3 Fabrications:** Without RAG, base Qwen3 hallucinated fake emails (`ayushraj@vijayawada.ac.in`), fake blood groups (`type A positive`), and fake movies (`"Kuch Hoon Deewana"`).
2. **Abstention Phrasing in Small Models:** When facts are missing, small 0.6B models instructed to "say you do not know" occasionally output literal paraphrases like *"You do not know"*, requiring regex normalization in evaluation metrics.
3. **Devanagari / Cross-Script Lexical Gap:** Pure English keyword search failed on Hindi queries (`"आयुष राज कौन हैं?"`), demonstrating the need for multi-script transliteration tags in Phase 2.

---

## 6. Phase 5 Multi-Suite Live Gateway Evaluation (Suites A–F)
Phase 5 upgraded evaluation beyond single-turn local LLM harnesses (`Suite A`: preserved `21/30 = 70.0%`, `100%` auth) into [`evaluate_gateway_phase5.py`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/labs/evaluation/evaluate_gateway_phase5.py) testing the complete running HTTP stack:
- **Suite B (60 Personalized Cases):** `60/60 (100.0%)`, Retrieval Hit `100.0%`, MRR `0.9674`, LLM Bypass `55.0%`, Mean Latency `2.2711s` (Median `0.1442s`).
- **Suite C (16 Multi-Turn Scenarios, 62 Turns):** `16/16 scenarios` & `62/62 turns (100.0%)`, Mean Turn Latency `1.6341s`.
- **Suite D (24 Multilingual Cases):** `24/24 (100.0%)` across `en`, `hi`, `hinglish`, and `mixed` scripts (`91.67%` LLM bypass, Mean `0.6024s`).
- **Suite E (Adversarial & D1 Burst):** `7/7` adversarial injections blocked (`0` leaks) + 15-thread live D1 burst @ 10 RPM returning exact `200=10, 429=5, Retry-After=True`.
- **Suite F & Live Browser E2E:** Verified deterministic (`22.9–73.7ms`) vs LLM (`1.34–1.62s`) streaming TTFT, temperature sweep (`T=0.1/0.2/0.3`), and Playwright E2E persistence.

---

## 7. Relevant AyushLM Files
- [labs/evaluation/evaluate_gateway_phase5.py](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/labs/evaluation/evaluate_gateway_phase5.py) — Multi-suite live gateway evaluator.
- [data/evaluation_prompts.json](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/data/evaluation_prompts.json) — Historical 30-case baseline dataset.
- [labs/evaluation/evaluate.py](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/labs/evaluation/evaluate.py) — Historical evaluation runner.
- [tests/test_evaluation.py](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/tests/test_evaluation.py) — Automated Python test suite.
