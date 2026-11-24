# 17 — Controlled Latency Profiling Report: Pipeline Breakdown & Root-Cause Diagnosis

> **Status:** Empirical Profiling Complete & Verified  
> **Target System:** AyushLM V1.0 Gateway & Grounded Inference  
> **Database:** Cloudflare D1 Local Emulation (99 records, 699 tags, 1,160 aliases)  
> **Model:** `ayushlm-v1` (Base Qwen3 0.6B Q4_K_M GGUF, 751.63M parameters)  
> **Host Hardware:** Windows 11 x64, 8 GB RAM, CPU-bound inference  
> **Date:** 2026-11-24

---

## 1. Executive Summary & Root-Cause Resolution

Phase 2 reported an increase in mean response latency from **1.4446 seconds** (Phase 1 Baseline) to **9.6598 seconds** (Phase 2 Personalized Suite).  
A controlled latency profiling investigation was conducted using `labs/evaluation/profile_latency.py` to isolate each millisecond component across the request lifecycle.

### Stage-by-Stage Latency Distribution

```mermaid
pie title End-to-End Latency Distribution (Warm Inference ~12.0s)
    "Gateway & SQL Retrieval (29 ms)" : 0.2
    "Model Loading (21 ms)" : 0.2
    "Prompt Evaluation (1,535 ms)" : 12.8
    "Thinking Token Generation (8,335 ms)" : 69.5
    "Content Token Generation (2,084 ms)" : 17.3
```

---

## 2. Empirical Stage Breakdown

| Pipeline Stage | Warm Query 1 (Education) | Warm Query 2 (Music) | Unknown Fact (Abstention) | Mean Warm Overhead | % of Total Time |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Query Normalization** | 0.96 ms | 0.15 ms | 0.07 ms | **0.39 ms** | $< 0.01\%$ |
| **D1 SQL Candidate Fetch** | 74.39 ms (cold cache) | 13.85 ms | 3.04 ms | **8.45 ms** | $0.08\%$ |
| **Tag & Alias Scoring** | 45.05 ms | 15.09 ms | 5.47 ms | **10.28 ms** | $0.10\%$ |
| **Context Construction** | 0.01 ms | 0.02 ms | 0.004 ms | **0.01 ms** | $< 0.01\%$ |
| **Total Gateway Overhead** | **120.42 ms** | **29.10 ms** | **8.58 ms** | **19.13 ms** | **$< 0.2\%$** |
| **Model Load Duration** | 8,183 ms (cold load) | 20.9 ms | 16.8 ms | **18.85 ms** | $0.19\%$ |
| **Prompt Evaluation** | 2,528.8 ms | 1,535.8 ms | 869.1 ms | **1,202.4 ms** | $12.0\%$ |
| **Generation Duration** | 17,418.3 ms | 10,419.5 ms | 6,174.2 ms | **8,296.8 ms** | **$83.0\%$** |
| **Total Request Duration** | **28.266 s** (cold load) | **12.048 s** | **7.110 s** | **9.579 s** | **100.0%** |

---

## 3. Core Findings & Diagnostic Insights

### 3.1 The Database & Gateway are Ultra-Fast ($< 30\text{ ms}$)
- SQL query execution across 99 records, 699 tags, and 1,160 aliases completes in **$8.5\text{ ms} - 29.1\text{ ms}$**.
- The D1 relational database, AST parser, and normalizer introduce near-zero perceptible latency.

### 3.2 The Primary Bottleneck: Qwen3 Internal Chain-of-Thought Generation
- In Query 2 ("Favourite singers"), the model generated **261 total output tokens**:
  - Thinking tokens generated: **$\approx 205$ tokens (879 characters)**.
  - Final answer content: **$\approx 56$ tokens (226 characters)**.
- At an average CPU generation speed of **$25.05\text{ tokens/sec}$**, generating 205 thinking tokens requires:
  $$\frac{205\text{ tokens}}{25.05\text{ tok/s}} \approx 8.18\text{ seconds}$$
- **Conclusion:** Over **$80\%$ of generation latency** is consumed by the model generating internal reasoning sentences before outputting its final response.

### 3.3 Phase 1 vs Phase 2 Discrepancy Explained
- In Phase 1, prompts were short (50–100 tokens), context was brief, and generation was bounded, yielding $\approx 1.44\text{s}$.
- In Phase 2, rich context (~250–300 prompt tokens) triggered extended chain-of-thought reasoning in Qwen3, yielding $\approx 9.66\text{s}$.

---

## 4. Phase 3 & Phase 5 Optimization Strategy

1. **Streaming Responses (SSE):** By streaming tokens to the client as they are generated, the user experiences **Time-to-First-Token (TTFT)** ($\approx 1.5\text{s}$), masking total generation latency.
2. **Deterministic Abstention Fast-Path:** In queries where zero topical records match, the gateway immediately returns `"I do not have that information about Ayush Raj yet."` in **$< 1\text{ ms}$**, bypassing the LLM completely.
3. **Context Trimming & Budgeting:** Enforcing top-$K = 2$ instead of top-$K = 3$ reduces prompt tokens from 293 to ~160, accelerating prompt evaluation duration by $\approx 40\%$.
4. **Cloud Run GPU / vCPU Scaling (Phase 6):** Transitioning from local laptop CPU (25 TPS) to Cloud Run or dedicated inference hardware will reduce generation time from 8s to $< 800\text{ ms}$.
