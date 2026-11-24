# ADR-002: Selection of RAG over Fine-Tuning for Personal Knowledge

- **Status:** Accepted
- **Date:** 2026-11-24
- **Decision Makers:** Ayush Raj (`ayushcmd`)

---

## 1. Context & Problem Statement
Personal knowledge about an individual (current projects, routines, contact info, recent achievements) evolves continuously. We must determine the optimal engineering technique to make an LLM aware of these facts while ensuring immediate updates, zero hallucinations, and strict privacy isolation.

---

## 2. Alternatives Considered
1. **Fine-Tuning / Full Retraining:**
   - Attempting to bake personal facts into model weight parameters via Supervised Fine-Tuning (SFT) or LoRA.
2. **Retrieval-Augmented Generation (RAG):**
   - Storing structured facts in an external database (D1 / SQLite) and dynamically injecting authorized, relevant facts into the context window at inference time.
3. **Hardcoded Static System Prompt:**
   - Putting every personal fact into the system prompt permanently.

---

## 3. Decision
Adopt **Retrieval-Augmented Generation (RAG)** as the primary customization mechanism:
- Knowledge records are stored as structured JSON/SQL entries with timestamps and visibility tags (`public` vs `private`).
- At request time, the gateway queries only authorized records matching user keywords or queries, formats them as read-only data, and injects them into the model's context window.

---

## 4. Rationale & Trade-offs
- **Immediate Consistency:** Editing a fact in the database takes effect instantly without retraining or re-quantizing model weights.
- **Privacy & Authorization:** Database queries enforce visibility filters (`WHERE visibility = 'public'`) *before* text reaches the LLM. With fine-tuning, private knowledge is permanently baked into weights and cannot be reliably hidden from clever jailbreaks.
- **Hallucination Reduction:** The model is explicitly instructed to cite facts directly from the supplied context.
- **Cost & Compute:** Fine-tuning requires GPU compute, training data pipelines, and repeated deployments. RAG runs on commodity CPU and edge databases with zero training costs.
