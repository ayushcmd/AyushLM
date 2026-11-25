# Chapter 31 — API Integration Engineering: Contracts, SDKs & Proxies

> **Phase 7 Curriculum Chapter** | Track: `study-lm/`  
> **Grounded Code:** [openapi.yaml](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/docs/developers/openapi.yaml), [integrations/](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/integrations/), [docs/developers/README.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/docs/developers/README.md)

---

## 1. Introduction to API Integration Engineering

Modern AI platforms rarely operate in isolation. They serve as intelligence engines powering diverse external digital experiences—personal portfolios, documentation wikis, mobile apps, and command-line interfaces.

API integration engineering focuses on designing clean, predictable, machine-consumable interfaces that enable third-party systems to consume AI capabilities securely, reliably, and with minimal integration friction.

```text
       ┌────────────────────────┐
       │   External Developer   │
       │    Website / Client    │
       └───────────┬────────────┘
                   │
                   ▼  (OpenAPI 3.1 Contract: /v1/chat/completions)
       ┌────────────────────────┐
       │ Edge API Gateway       │
       │ - Key Hash Check       │
       │ - Sliding-Window Rate  │
       │ - Scope Enforcement    │
       └───────────┬────────────┘
                   │
                   ▼
       ┌────────────────────────┐
       │ Grounded AI Engine     │
       └────────────────────────┘
```

---

## 2. API Contract Design with OpenAPI 3.1.0

An API contract serves as the formal specification between provider and consumer. In AyushLM V1.0, the contract is formalized using **OpenAPI 3.1.0**:

### Key Principles of Machine-Readable Contracts:
1. **Schema Validation:** Strict request and response schemas defined in JSON Schema (Draft 2020-12) format.
2. **Standard Compatibility:** Full conformance with OpenAI's Chat Completions interface (`/v1/chat/completions`), allowing developers to use existing OpenAI client libraries simply by overriding `baseURL`.
3. **Transparent Error Contracts:** RFC 7807-style error payloads detailing exact error types, HTTP status codes, and recovery guidance:
   ```json
   {
     "error": {
       "message": "Invalid request schema.",
       "type": "invalid_request_error",
       "code": "invalid_value"
     }
   }
   ```

---

## 3. Client Architecture Patterns

When external applications integrate with AyushLM, they follow one of two architectural patterns:

### Pattern A: Backend Proxy Route (Confidential Clients)
For server-rendered web applications (Next.js, Express, Django, FastAPI):
- The server stores the secret AyushLM Bearer API key (`aylm_live_...`).
- The browser client talks to its own server endpoint (`/api/chat`).
- The server validates user sessions and proxies requests to `https://ayushlm-api.ayushcmd08.workers.dev`.
- **Security Guarantee:** The API key is never exposed to public browser devtools.

### Pattern B: Serverless Edge Forwarder (Jamstack Sites)
For static websites hosted on GitHub Pages or Vercel:
- A lightweight serverless function (such as a Cloudflare Worker or Vercel Edge Function) acts as a gateway.
- The forwarder injects the secret API key server-side from environment variables.
- Implements origin verification (`Access-Control-Allow-Origin: https://ayushraj.dev`) and rate limiting.

---

## 4. Building Multi-Language Client Implementations

### TypeScript / Node.js Streaming Client:
Leverages standard Web Fetch and `ReadableStream` primitives with typed async iteration:
```typescript
const response = await fetch('https://ayushlm-api.ayushcmd08.workers.dev/v1/chat/completions', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${apiKey}`,
  },
  body: JSON.stringify({ model: 'ayushlm-v1', messages, stream: true }),
});
```

### Zero-Dependency Python Client:
Uses Python's standard `urllib.request` without requiring `requests` or `httpx` to minimize dependency bloat and guarantee portable deployment across cloud runtime environments.

---

## 5. Summary & Key Takeaways

1. **Contract-First Development:** Defining OpenAPI specifications upfront eliminates ambiguity and enables automatic client generation.
2. **Provider Decoupling:** Consumers interact with `ayushlm-v1`; the underlying LLM provider can be switched without breaking clients.
3. **Secret Hygiene:** Never pass API keys to untrusted browser JavaScript; always enforce proxy-mediated access.
