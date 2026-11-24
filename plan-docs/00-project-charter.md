# 00 — Project Charter: AyushLM V1.0

## 1. Executive Summary
**AyushLM V1.0** is a centralized personal language intelligence platform and developer API built around an optimized, quantized open-weight model (Qwen3 0.6B). It allows Ayush Raj to maintain a living, structured digital repository of personal and professional knowledge, and exposes that knowledge securely to personal chat clients, portfolio websites, and external applications through OpenAI-compatible endpoints.

Importantly, AyushLM is **not** a foundation model trained from scratch. It utilizes modern Retrieval-Augmented Generation (RAG) and runtime prompt engineering to ensure factual accuracy without requiring model retraining when facts change.

---

## 2. Project Identity & Governance
- **Product Name:** AyushLM  
- **Release Version:** V1.0  
- **Semantic Version:** 1.0.0  
- **Model Identifier:** `ayushlm-v1`  
- **Owner & Author:** Ayush Raj  
- **GitHub Username:** `ayushcmd`  
- **Repository:** `https://github.com/ayushcmd/AyushLM.git`  
- **Git Author Email:** `ayush_24a12res897@iitp.ac.in`  
- **Local Working Directory:** `C:\Projects\1.GITHUB-ayushcmd\AyushLM`  

---

## 3. Core Objectives

### Primary Objective
Deliver a responsive, truthful personal AI that accurately answers questions about Ayush Raj based exclusively on authorized, explicitly provided facts, with clear abstention when data is missing.

### Secondary Objective
Provide a centralized API gateway that dispenses cryptographically secure, scoped API keys (`ayush_sk_...`) so multiple external client applications (portfolio, blogs, internal scripts) can query AyushLM with fine-grained authorization.

### Educational Objective
Master practical AI engineering, local LLM orchestration, model quantization, RAG systems, edge compute (Cloudflare Workers & D1), containerized serverless inference (llama.cpp on Cloud Run), API security, and DevOps through rigorous, hands-on construction.

---

## 4. Scope & Boundaries

### In Scope (Must-Have for V1.0)
- Clean, responsive React web chat UI with Markdown rendering.
- Private knowledge management dashboard with CRUD, tagging, and visibility controls.
- Cryptographically hashed API key generation and revocation with per-key rate limits.
- OpenAI-compatible REST API endpoints (`/v1/models`, `/v1/chat/completions`, `/health`).
- Strict RAG architecture with public/private knowledge authorization applied before retrieval.
- Local inference provider (Ollama) and production cloud provider (llama.cpp on Cloud Run).
- Scale-to-zero serverless architecture targeting minimal or zero monthly cost.
- Comprehensive automated test suite and regression evaluation dataset.

### Out of Scope (Excluded from V1.0)
- Pretraining a foundation model from scratch.
- Continuous web scraping or automated passive surveillance of personal activity.
- Autonomous agentic capabilities (e.g. executing financial transactions, sending unauthorized emails).
- Native iOS or Android mobile application (a responsive web application is sufficient).
- Paid dedicated GPU instances running 24/7.
- Heavyweight framework lock-in (LangChain, LlamaIndex, Redis, Kubernetes).

---

## 5. Success Metrics & Verification Gates
1. **Factual Accuracy:** >= 90% accuracy across a baseline suite of 30+ evaluation queries.
2. **Abstention on Unknowns:** >= 90% correct refusal to answer questions not present in knowledge records.
3. **Zero Privacy Leakage:** 100% strict isolation—zero private knowledge records accessible via public API keys or unauthenticated routes.
4. **Latency Target:** p50 response latency < 2.5 seconds on local hardware; cold-start on Cloud Run documented and bounded.
5. **Operating Cost:** $0.00/month baseline within free tier allocations for low-volume personal usage.
