# AyushLM Evaluation & Benchmarking Suite

This directory contains the automated evaluation and performance benchmarking harnesses for **AyushLM V1.0**, implemented using the Python standard library.

---

## 1. Overview of Tools

| Script | Purpose |
| :--- | :--- |
| `metrics.py` | Statistical functions (mean, median, stdev, nearest-rank percentile) and response classification logic. |
| `evaluate.py` | Executes the 30-prompt evaluation dataset across Base Qwen3, Ungrounded AyushLM, and Grounded AyushLM. |
| `benchmark.py` | Measures cold/warm latency, streaming Time-To-First-Token (TTFT), tokens-per-second (TPS), and temperature sweeps. |

---

## 2. Evaluation Modes Supported in `evaluate.py`

1. **`--mode grounded` (AyushLM Production RAG):**
   - Retrieves scoped records from `data/knowledge.eval.json`.
   - Injects authorized facts into `ayushlm-v1` context.
   - Evaluates factual groundedness, hallucination resistance, and authorization boundaries.
2. **`--mode ungrounded` (AyushLM System Prompt Only):**
   - Passes questions to `ayushlm-v1` with system instructions but zero retrieved context records.
   - Evaluates whether system prompts alone can prevent hallucinations.
3. **`--mode base` (Raw Qwen3 0.6B):**
   - Evaluates base unaligned `qwen3:0.6b` to establish baseline priors and measure the reduction in hallucinations achieved by AyushLM.

---

## 3. Execution Commands

### Run Full 30-Prompt Grounded Evaluation:
```powershell
python -m labs.evaluation.evaluate --mode grounded --output plan-docs/evaluation/eval_grounded.json
```

### Run Base Model Evaluation for Comparison:
```powershell
python -m labs.evaluation.evaluate --mode base --output plan-docs/evaluation/eval_base.json
```

### Run Runtime Latency & Streaming TTFT Benchmark:
```powershell
python -m labs.evaluation.benchmark --iterations 5 --output plan-docs/evaluation/benchmark_metrics.json
```
