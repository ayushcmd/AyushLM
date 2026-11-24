# Chapter 10 — Baseline Experiments & Empirical Observations

This document records the empirical results, log outputs, and architectural implications of the baseline experiments conducted during Phase 0.

---

## Experiment 1: Base Model Coherence & General Intelligence
- **Command:** `ollama run qwen3:0.6b`
- **Prompt:** *"Explain what a large language model is in three sentences."*
- **Result:**
  The model generated a clear, grammatically sound, three-sentence explanation defining an LLM as a deep learning neural network trained on extensive text datasets to predict next tokens and generate human-like language.
- **Architectural Takeaway:**
  Qwen3 0.6B demonstrates strong language modeling priors and instruction adherence for general-domain queries despite its small footprint.

---

## Experiment 2: Un-grounded Personal Query & Hallucination
- **Command:** `ollama run qwen3:0.6b`
- **Prompt:** *"Who is Ayush Raj? /no_think"*
- **Result:**
  The model hallucinated that Ayush Raj was a prominent AI researcher associated with Google who had founded Google's AI lab.
- **Architectural Takeaway:**
  This empirical observation validates that an un-grounded base model cannot be trusted with personal information. It proves why Retrieval-Augmented Generation (RAG) is non-negotiable for AyushLM: the model must be forced to abstain when records are missing and answer exclusively from verified records when present.

---

## Experiment 3: Ollama Runtime Thinking Controls
- **Command:** `ollama run qwen3:0.6b`
- **Prompt:** Entering `/no_think` as a prompt suffix.
- **Result:**
  The `/no_think` suffix in the interactive CLI did not disable the displayed thinking block output (`<think>...</think>`).
- **Investigation & Finding:**
  In Ollama 0.40.x, the interactive CLI handles thinking differently from the HTTP API. In the REST API (`/api/chat` or `/v1/chat/completions`), sending `"think": false` in the JSON request payload deterministically disables the thinking phase.
- **Engineering Solution:**
  All programmatic integrations (`labs/chat.py` and the Hono Cloudflare Worker gateway) will supply `"think": false` directly in the request payload, eliminating wasted reasoning tokens and accelerating response latency.
