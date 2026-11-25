# Chapter 25 — Performance Engineering & Benchmark Reproducibility

## 1. Definition
**Performance Engineering** in language model systems is the systematic measurement, analysis, and optimization of latency, throughput, memory consumption, and compute efficiency under controlled hardware workloads.

---

## 2. Latency vs Throughput
- **Latency (Execution Time):** How long a single request takes to complete (measured in seconds or milliseconds).
- **Time-to-First-Token (TTFT):** Duration from request submission until the first streaming token arrives at the client.
- **Throughput (Tokens-Per-Second / TPS):** Number of output tokens generated per unit of time:
  $$\text{TPS} = \frac{\text{Generated Tokens}}{\text{Generation Duration (seconds)}}$$

---

## 3. Server-Reported Metrics vs Client-Measured Latency
An essential distinction in API benchmarking:
- **Server-Reported Compute Duration ($t_{server}$):** Measures internal inference engine time (prompt processing + model evaluation) reported by Ollama / `llama.cpp`.
- **Client-Measured Latency ($t_{client}$):** Measures full round-trip time experienced by the caller:
  $$t_{client} = t_{dns} + t_{tcp} + t_{request\_upload} + t_{server} + t_{response\_download} + t_{json\_parse}$$
- On a local development machine using `http://127.0.0.1:11434`, $t_{client} - t_{server} \approx 3\text{ms} - 80\text{ms}$ (socket framing and JSON serialization). Over a wide-area network or edge worker proxy, network transit adds tens of milliseconds.

---

## 4. Percentiles, Standard Deviation & Small-Sample Instability

### 4.1 Why Mean is Misleading
Mean latency is heavily skewed by outliers (e.g. cold starts or OS page faults). Percentiles provide realistic operational bounds:
- **Median (P50):** The 50th percentile; represents typical user experience.
- **P95:** 95% of requests complete faster than this value; captures degraded edge cases.
- **P99:** 99th percentile tail latency.

### 4.2 Mathematical Percentile Formulation
AyushLM implements linear interpolation of nearest ranks in `metrics.py`:
$$\text{Rank} = \frac{P}{100} \times (N - 1)$$
Given sorted values $V$:
$$V_P = V_{\lfloor\text{Rank}\rfloor} \cdot (1 - w) + V_{\lceil\text{Rank}\rceil} \cdot w$$
where $w = \text{Rank} - \lfloor\text{Rank}\rfloor$.

### 4.3 Small-Sample Instability Caveat
> [!WARNING]
> High percentiles (P95, P99) estimated from small sample sizes ($N < 20$) have high statistical variance and sample sensitivity. A single spike dramatically alters P95 when $N=5$. Formal production SLA benchmarks require $N \ge 1,000$ requests under simulated load.

---

## 5. Empirical Performance Benchmark (AyushLM V1.0)
Measured sequentially on Windows 11 x64 (8.0 GB RAM, CPU inference, `qwen3:0.6b` Q4_K_M):

```text
Warm Client Latency:
  ├── Minimum:  0.4497s
  ├── Median:   1.6183s
  ├── Mean:     1.4584s
  ├── P95:      2.3961s
  └── Maximum:  2.4976s

Streaming Time-To-First-Token (TTFT):
  ├── Minimum:  0.0680s (68 ms!)
  ├── Mean:     0.1803s (180 ms)
  └── Median:   0.2238s

Throughput Rates:
  ├── Prompt Processing Speed: 468.9 tokens/sec
  └── Token Generation Speed:  36.12 tokens/sec
```

---

## 6. Phase 5 Readiness Assessment & Model Capacity Planning
Before containerizing in Phase 6 (`llama.cpp` + Cloud Run scale-to-zero), Phase 5 profiled end-to-end RAM (`~783 MB` active for `ayushlm-v1` at `num_ctx: 2048` on 8 GB Windows host), warm CPU generation throughput (`31.89–34.27 tok/s`), and compute offloading (`55%–91.67%` deterministic LLM bypass via Routes A/B/D). Read [`plan-docs/24-model-capacity-and-production-readiness.md`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/24-model-capacity-and-production-readiness.md) for the Qwen3 0.6B retention vs. `Qwen3 1.7B` upgrade analysis.

---

## 7. Relevant AyushLM Files
- [labs/evaluation/benchmark.py](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/labs/evaluation/benchmark.py) — Runtime benchmarking suite.
- [labs/evaluation/metrics.py](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/labs/evaluation/metrics.py) — Statistical percentile calculations.
