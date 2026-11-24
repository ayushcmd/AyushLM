# 04 — System Architecture & Topology

## 1. High-Level Logical Topology

```mermaid
flowchart TD
    subgraph Clients["Client Applications"]
        UI["Web Chat UI (React / Pages)"]
        Portfolio["Ayush Portfolio Website"]
        Apps["External Scripts & Apps"]
    end

    subgraph Gateway["Edge API Gateway (Cloudflare Workers / Hono)"]
        Auth["Authentication & Scopes Middleware\n(SHA-256 Key Verification)"]
        RateLimit["Rate Limiter & Quota Counter"]
        RAG["RAG Engine & Context Builder"]
        Provider["Inference Provider Abstraction"]
    end

    subgraph Persistence["Storage Layer (Cloudflare D1)"]
        KeysDB[("API Keys & Usage Logs")]
        KnowledgeDB[("Personal Knowledge Records")]
    end

    subgraph Inference["Inference Infrastructure"]
        LocalOllama["Local Dev: Ollama\n(http://127.0.0.1:11434)\nQwen3 0.6B"]
        CloudRun["Cloud Prod: llama.cpp\nGoogle Cloud Run (Scale-to-Zero)\nQuantized GGUF"]
    end

    UI -->|HTTPS + Bearer Key| Auth
    Portfolio -->|HTTPS + Public Scoped Key| Auth
    Apps -->|HTTPS + Scoped Key| Auth

    Auth --> RateLimit
    RateLimit --> RAG
    
    Auth -.->|Verify Hash| KeysDB
    RAG <-->|SQL Filtered by Scope| KnowledgeDB

    RAG -->|Constructed Prompt| Provider

    Provider -->|Local Provider| LocalOllama
    Provider -->|Cloud Provider| CloudRun

    LocalOllama -->|Stream / JSON Response| Provider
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
