# ADR-005: Client-Side Local Conversation Persistence via IndexedDB

> **Status:** Accepted  
> **Date:** 2026-11-24  
> **Deciders:** Ayush Raj (`ayushcmd`), Coding Agent  
> **Technical Scope:** Conversation Storage, Privacy Architecture & Data Protection

---

## 1. Context & Problem Statement
In conventional AI SaaS platforms (e.g. OpenAI, Anthropic), all user prompts, completions, and conversation histories are permanently stored on centralized backend databases.  
For AyushLM, storing user conversation logs on the server introduces severe liabilities:
1. **Privacy Invariant Violation:** Visitors querying AyushLM about Ayush Raj or interacting with the model may send sensitive inputs. Storing these on Cloudflare D1 creates compliance and data exposure risks.
2. **Database Storage Bloat:** Writing multi-turn chat threads into serverless D1 would quickly exhaust free storage tiers and generate redundant write operations.
3. **Owner Intent:** The project owner explicitly mandated that all ordinary conversation history must remain client-side by default.

---

## 2. Decision
We establish a **Strict Client-Side Conversation Persistence Architecture**:
1. **IndexedDB as Chat Store:** All conversation IDs, message arrays, timestamps, pinned flags, and conversation titles are persisted exclusively in browser **IndexedDB** on the user's local machine.
2. **Serverless Statelessness:** Cloudflare D1 stores knowledge records, tags, aliases, API key hashes, and non-sensitive request metrics. It **never** stores chat transcripts or user prompts.
3. **Inference Context Bounding:** When the client sends a message, the browser sends bounded recent conversation context ($\le 4\text{ turns}$) directly in the request body for inference processing, which is discarded from server memory upon response stream completion.
4. **Client Control:** The user is provided client-side actions to export history (JSON/Markdown), clear threads, or toggle temporary/incognito chat.

---

## 3. Consequences

### Positive
- **Absolute Privacy:** User conversations never touch persistent server disk. Zero possibility of server-side transcript data leaks.
- **Zero Cloud Storage Cost:** Chat storage scales with client devices at zero operating cost to AyushLM.
- **Offline Thread Browsing:** Users can inspect previous conversations locally even without internet connectivity.

### Negative / Trade-offs
- **No Cross-Device Sync:** Conversations initiated on a mobile phone do not appear on a desktop computer unless manually exported/imported.
- **Browser Eviction Risk:** Clearing browser site data or aggressive storage eviction on mobile browsers can delete local chat history.
