# 28 — External Inference Privacy, Security & Data Boundary Policy

> **Phase:** Phase 5B — Multi-Model Intelligence & Groq Integration  
> **Primary Source Files:** [privacyPolicy.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/intelligence/privacyPolicy.ts), [inferenceConfig.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/config/inferenceConfig.ts), [adminInference.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/routes/adminInference.ts)

---

## 1. Zero-Trust External Data Classification

Before any remote inference call can be dispatched to Groq or any future external provider, `evaluateProviderPrivacyPolicy()` classifies payload content against strict fail-closed rules:

1. **Private Personal Knowledge (`visibility = 'private'`):** **Hard-locked local (`ollama`)**. Never transmitted to Groq under `auto`, `prefer_groq`, `prefer_qwen`, or fallback paths. `PUT /v1/admin/inference/settings` explicitly rejects `{ allow_private_external: true }` with `HTTP 403 Forbidden`.
2. **Owner Conversation Threads:** If a conversation has `isOwnerConversation = true` AND touched personal or private history (`hasPrivateOrPersonalHistory = true`), subsequent turns remain strictly on self-hosted inference (`owner_personal_history_local_only`).
3. **Public Personal Portfolio Excerpts (`visibility = 'public'`):** Default **`allowPublicKnowledgeExternal = false`** (`GROQ_ALLOW_PUBLIC_KNOWLEDGE=false`). Public personal RAG remains locally executed until explicitly enabled by the owner inside AyushLM Studio after confirming remote provider retention policy.
4. **General Conversation, Coding, Humor & Hypotheticals:** Zero D1 records injected (`containsPrivateKnowledge: false`, `containsApprovedPublicKnowledge: false`). Eligible for Groq without touching any personal knowledge store.

---

## 2. Credential & Prompt Sanitization

- `sanitizeMessagesForExternalProvider()` scrubs API keys (`aylm_*`, `gsk_*`), session cookies (`ayush_sess_*`), and `Bearer` headers into `[REDACTED_CREDENTIAL]`.
- Client-injected `system` messages and personal conversational history are stripped when calling external models unless explicitly cleared by policy.
- `/v1/admin/inference` strictly returns boolean `groq_configured` and masked status labels—zero API key bytes or key prefixes are exposed over HTTP.

---

## 3. Groq Data Retention Awareness

Default external API providers may retain transient logs for debugging/abuse mitigation (e.g., up to 30 days on default Groq API tiers unless Zero Data Retention is explicitly enabled in Groq Console Data Controls). AyushLM surfaces this exact reminder directly in the Studio explicit opt-in banner (`allow_public_knowledge_external`) and never assumes or claims ZDR is active unless manually enabled by the owner.
