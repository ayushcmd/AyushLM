# 04 — System Architecture & Topology

## 1. High-Level Logical Topology

```mermaid
flowchart TD
    subgraph Clients["Client Applications"]
        UI["Web Chat & Studio SPA\n(https://ayushlm.pages.dev)"]
        ProxyFn["Pages Function Proxy\n(/api/* -> Service Binding AYUSHLM_API)"]
        Apps["External Developer APIs\n(Bearer aylm_... -> ayushlm-api.workers.dev)"]
    end

    subgraph Gateway["Edge API Gateway (Cloudflare Workers / Hono)"]
        Auth["Authentication & Scopes Middleware\n(PBKDF2 Cookies + SHA-256 Keys)"]
        RateLimit["Sliding-Window Rate Limiter & Quotas"]
        RAG["Hybrid Router (Routes A–F) & Privacy Gate"]
        Provider["Inference Provider Registry"]
    end

    subgraph Persistence["Storage Layer (Cloudflare D1: ayushlm-production)"]
        KeysDB[("API Keys, Sessions & Quotas")]
        KnowledgeDB[("Personal Knowledge Records")]
    end

    subgraph Inference["Active V1.0 Cloud Inference (Qwen3/Cloud Run Retired V1.0)"]
        Deterministic["Routes A / B / E & Private Summaries\n(D1 Deterministic Engine, $0 Tokens)"]
        GroqCloud["Groq Cloud Free API\n(openai/gpt-oss-20b / 120b)\nGeneral & Approved Public RAG Only"]
    end

    UI -->|Same-Origin /api/*| ProxyFn
    ProxyFn -->|Service Binding| Auth
    Apps -->|HTTPS Bearer| Auth

    Auth --> RateLimit
    RateLimit --> RAG

    Auth -.->|Verify Hash| KeysDB
    RAG <-->|SQL Filtered by Visibility| KnowledgeDB

    RAG -->|Identity, Facts, Private Boundary| Deterministic
    RAG -->|Sanitized Public/General Prompt| Provider
    Provider -->|HTTPS SSE / JSON| GroqCloud
    GroqCloud -->|Stream / JSON Response| Provider
    CloudRun -->|Stream / JSON Response| Provider
    Provider -->|Standardized OpenAI Response| UI
```

---

## 2. Request Lifecycle & Sequence

```mermaid
sequenceDiagram
    autonumber
    actor User as Client Application
    participant GW as Hono Gateway (Worker)
    participant D1 as Cloudflare D1
    participant Model as Inference Engine (Ollama/llama.cpp)

    User->>GW: POST /v1/chat/completions (Bearer Key + Messages)
    GW->>GW: Hash API Key (SHA-256)
    GW->>D1: Query API Key record (hash, scopes, active, rate_limit)
    alt Invalid or Revoked Key
        GW-->>User: 401 Unauthorized / 403 Forbidden
    end

    GW->>GW: Check Rate Limit & Usage
    alt Rate Limit Exceeded
        GW-->>User: 429 Too Many Requests
    end

    GW->>D1: Fetch Knowledge Records (WHERE visibility IN (allowed_scopes))
    D1-->>GW: Matching Factual Records
    
    GW->>GW: Score & Filter Context (Context Budget: <= 1200 tokens)
    GW->>GW: Construct Grounded Prompt (Facts as Data, Anti-Injection)

    GW->>Model: POST /api/chat or /completion
    Model-->>GW: Generated Text (with think=false)
    GW->>D1: Update API Key usage stats (last_used_at, request_count)
    GW-->>User: 200 OK (OpenAI-compatible ChatCompletion JSON)
```

---

## 3. Provider Abstraction Layer

To ensure portability between local development and cloud production, the gateway interacts with models through a unified `InferenceProvider` interface:

```typescript
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface InferenceOptions {
  model: string;
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  stream?: boolean;
}

export interface InferenceProvider {
  chat(messages: ChatMessage[], options: InferenceOptions): Promise<{
    content: string;
    evalCount?: number;
    elapsedSeconds: number;
  }>;
  health(): Promise<boolean>;
}
```

- **Local Provider:** Maps requests to Ollama's native `/api/chat` format running on `http://127.0.0.1:11434`.
- **Production Provider:** Maps requests to the standard `/v1/chat/completions` endpoint of `llama.cpp` server hosted on Cloud Run.
- Application business logic remains identical regardless of deployment target.

---

## 4. Frontend Architecture & Client Storage Topology (ADR-011)

In accordance with [ADR-011](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/decisions/011-canonical-single-frontend-application-architecture.md), the entire presentation and administration tier is implemented as a single, canonical Vite + React 19 Single Page Application in [`apps/web`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/web):

```mermaid
flowchart TD
    subgraph BrowserClient["Browser Client Architecture (apps/web)"]
        Router["Lightweight Typed Router (/ and /studio/*)"]
        ChatInterface["ChatGPT-Style Chat UI (Graphite Glass)"]
        StudioUI["Protected AyushLM Studio Administration"]
        AuthContext["Auth Context (Single-Owner PBKDF2 Session)"]
        ChatContext["Chat Context (Streaming SSE & AbortController)"]
        IDBStore[("Client IndexedDB: ayushlm_chat_v1\n(Stores: conversations, messages)\nNamespaces: 'guest' vs 'owner'")]
    end

    subgraph EdgeGateway["Edge API Gateway (apps/gateway)"]
        PublicEndpoints["/v1/chat/completions\n/health\n/auth/login"]
        AdminEndpoints["/v1/admin/knowledge\n/v1/admin/api-keys\n/v1/admin/telemetry"]
    end

    Router --> ChatInterface
    Router --> StudioUI

    ChatInterface --> ChatContext
    StudioUI --> AuthContext

    ChatContext <--> IDBStore
    AuthContext -->|Authenticated Cookie / Bearer| AdminEndpoints
    ChatContext -->|POST SSE Streams| PublicEndpoints
```

### 4.1 Client-Side Privacy Boundary
- **Zero Server-Side Chat Persistence:** No chat prompts, completions, or transcripts are stored in Cloudflare D1 or edge memory. All conversations reside exclusively on the user's local device in IndexedDB (`ayushlm_chat_v1`).
- **Namespace Isolation:** The database explicitly isolates `'guest'` threads from authenticated `'owner'` threads, with support for an ephemeral temporary chat mode that bypasses disk writes entirely.
- **Web Streams Streaming:** Incoming SSE chunks are consumed via `ReadableStreamDefaultReader` and decoded with `TextDecoder({ stream: true })`. User-initiated stops immediately trigger an `AbortController` cancellation signal to terminate upstream generation.

---

## 5. Phase 5 & Phase 5B Multi-Provider Hybrid Intelligence (`apps/gateway/src/intelligence/` & `src/inference/`)
- **Stateless Dialogue & Entity Tracking (`context.ts`, `conversationState.ts`):** Discards untrusted client `system` messages, orphaned prompts, abstained/error turns, and scans untruncated history to track `mentionedProjectIds` and `orderedPresentedProjects`.
- **Six Canonical Policy Routes (`router.ts`, `responsePolicy.ts`):** Routes across `ROUTE_A_DETERMINISTIC_FAST_PATH`, `ROUTE_B_VERIFIED_FACT` (including dynamic 38-record D1 `projectInventory.ts`), `ROUTE_C_LOCAL_PERSONAL_RAG` (`ayushlm-v1`), `ROUTE_D_EXTERNAL_GROQ_RAG` (explicit opt-in public only), `ROUTE_E_HELPFUL_UNCERTAINTY`, and `ROUTE_F_GENERAL_CONVERSATION` (casual chat, humor, creative hypotheticals, coding/math).
- **Provider Registry, Privacy Gate & Fallback (`registry.ts`, `groq.ts`, `privacyPolicy.ts`, `fallback.ts`, `usage.ts`):** Manages circuit-breaker cooldowns, atomic D1 free-tier quota reservation with `10%` safety headroom, fail-closed external privacy filtering (`GROQ_ALLOW_PRIVATE_DATA=false`), single-hop failover, and pre-first-token SSE interruption safeguards. See [25-multi-provider-architecture.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/25-multi-provider-architecture.md).
- **Dual-Mode Streaming Guardrails (`guardrails.ts`):** Wraps inference outputs in bounded 84-char prefix / 96-char tail streaming sanitizers (`StreamingResponseSanitizer`) and post-generation validators eliminating impersonation, `<think>` leakage, fabricated birthplaces, and appended suffix payloads. See [20-hybrid-intelligence-architecture.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/20-hybrid-intelligence-architecture.md).

