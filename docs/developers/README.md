# AyushLM Developer Integration Guide

> **Production Gateway Base URL:** `https://ayushlm-api.ayushcmd08.workers.dev`  
> **Pages Same-Origin Proxy:** `https://ayushlm.pages.dev/api`  
> **Model Identifier:** `ayushlm-v1`  
> **Authentication:** `Authorization: Bearer <API_KEY>`  

---

## 1. Overview & Architecture

AyushLM provides a centralized, OpenAI-compatible developer API to power conversational AI interfaces across Ayush Raj's digital ecosystem (personal portfolio, research publications, external tools, and partner apps).

All external applications interact with the centralized gateway. External websites **do not** duplicate personal knowledge databases and **never** connect directly to third-party model providers.

```text
External Applications (Portfolio, Blog, CLI, Mobile)
                      │
           HTTPS (Bearer aylm_live_...)
                      ▼
     Cloudflare Workers API Gateway (ayushlm-api)
                      │
   ┌──────────────────┴──────────────────┐
   ▼                                     ▼
Cloudflare D1 (SQL)                  Groq Cloud
Verified Knowledge RAG             GPT-OSS (20B / 120B)
(99 records, 699 tags)             Generative Fallback
```

---

## 2. API Key Management & Scopes

API keys are created by the owner inside **AyushLM Studio** (`https://ayushlm.pages.dev/studio` -> **API Keys**):

1. **Structured Format:** `aylm_<env>_<keyId>_<secret>` (e.g. `aylm_live_7a8f9b_d1e2f3...`).
2. **One-Time Disclosure:** The plaintext secret is disclosed **only once** upon creation. The backend stores only the SHA-256 hash at rest.
3. **Authorization Scopes:**
   - `public:read`: Default scope for portfolio widgets and external websites. Strictly restricted to approved public personal records; private records return deterministic abstention.
   - `private:read`: Reserved for owner personal tools.
   - `admin:write`: Reserved for administrative Studio operations.

---

## 3. Endpoints Reference

### 3.1 Health Check (`GET /health`)
```bash
curl https://ayushlm-api.ayushcmd08.workers.dev/health
```
Response:
```json
{
  "status": "healthy",
  "project": "AyushLM Gateway V1.0",
  "timestamp": "2026-11-25T11:41:27.732Z"
}
```

### 3.2 List Models (`GET /v1/models`)
```bash
curl https://ayushlm-api.ayushcmd08.workers.dev/v1/models
```
Response:
```json
{
  "object": "list",
  "data": [
    {
      "id": "ayushlm-v1",
      "object": "model",
      "owned_by": "ayushlm"
    }
  ]
}
```

### 3.3 Chat Completions (`POST /v1/chat/completions`)

#### Standard Non-Streaming JSON Response:
```bash
curl -X POST https://ayushlm-api.ayushcmd08.workers.dev/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer aylm_live_your_key_here" \
  -d '{
    "model": "ayushlm-v1",
    "messages": [
      {"role": "user", "content": "What degree is Ayush Raj pursuing?"}
    ],
    "stream": false
  }'
```

Response:
```json
{
  "id": "chatcmpl-a8b2c4d6",
  "object": "chat.completion",
  "created": 1732536000,
  "model": "ayushlm-v1",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "Ayush Raj is pursuing an Executive M.Tech in Artificial Intelligence and Data Science Engineering from the Indian Institute of Technology Patna (IIT Patna)."
      },
      "finish_reason": "stop"
    }
  ]
}
```

#### Real-Time SSE Streaming (`stream: true`):
```bash
curl -N -X POST https://ayushlm-api.ayushcmd08.workers.dev/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer aylm_live_your_key_here" \
  -d '{
    "model": "ayushlm-v1",
    "messages": [
      {"role": "user", "content": "Tell me about Ayush Raj."}
    ],
    "stream": true
  }'
```

Response stream:
```text
data: {"id":"chatcmpl-1","choices":[{"delta":{"content":"Ayush"}}]}
data: {"id":"chatcmpl-1","choices":[{"delta":{"content":" Raj"}}]}
data: {"id":"chatcmpl-1","choices":[{"delta":{"content":" is"}}]}
...
data: [DONE]
```

---

## 4. Code Examples

### 4.1 JavaScript / TypeScript (Node.js & Web)
```typescript
const response = await fetch('https://ayushlm-api.ayushcmd08.workers.dev/v1/chat/completions', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${process.env.AYUSHLM_API_KEY}`,
  },
  body: JSON.stringify({
    model: 'ayushlm-v1',
    messages: [{ role: 'user', content: 'What are Ayush Raj\'s flagship projects?' }],
  }),
});

const data = await response.json();
console.log(data.choices[0].message.content);
```

### 4.2 Python
```python
import os
import requests

response = requests.post(
    "https://ayushlm-api.ayushcmd08.workers.dev/v1/chat/completions",
    headers={"Authorization": f"Bearer {os.environ['AYUSHLM_API_KEY']}"},
    json={
        "model": "ayushlm-v1",
        "messages": [{"role": "user", "content": "What are Ayush Raj's skills?"}],
    },
)

print(response.json()["choices"][0]["message"]["content"])
```

### 4.3 Official OpenAI SDK
```python
from openai import OpenAI

client = OpenAI(
    base_url="https://ayushlm-api.ayushcmd08.workers.dev/v1",
    api_key=os.environ["AYUSHLM_API_KEY"],
)

response = client.chat.completions.create(
    model="ayushlm-v1",
    messages=[{"role": "user", "content": "Who is Ayush Raj?"}],
)
print(response.choices[0].message.content)
```

### 4.4 Web Embed: Reusable Chat Widget & Backend Proxy Pattern
To integrate AyushLM into an external website (such as a portfolio, documentation site, or blog):

```html
<!-- 1. Include the lightweight widget script -->
<script src="https://ayushlm.pages.dev/widget/ayushlm-widget.js" defer></script>

<!-- 2. Point to your server-side proxy route -->
<script>
  document.addEventListener('DOMContentLoaded', () => {
    AyushLMWidget.init({
      endpoint: '/api/chat', // Your server-side proxy endpoint
      title: 'AyushLM Assistant',
      theme: 'dark'
    });
  });
</script>
```

> **Security Rule:** Permanent API keys (`aylm_*`) must **never** be passed into the client widget or rendered in HTML attributes (`data-api-key` is strictly forbidden). The browser widget talks to your `/api/chat` server route, which injects `AYUSHLM_API_KEY` securely from server-side environment secrets.

---

## 5. Rate Limits & Quotas

| Tier / Client | Rate Limit | Daily Quota | Handling on Limit |
| :--- | :--- | :--- | :--- |
| **Developer API Keys** | 60 requests / min | 1,000 requests / day | HTTP 429 (`Retry-After: 60`) |
| **Public IP (Browser/Widget)** | 20 requests / min | 200 requests / day | HTTP 429 (`Retry-After: 60`) |
| **Owner Authenticated** | 120 requests / min | Unlimited | HTTP 429 |

When rate-limited, the API returns:
```json
{
  "error": "Too Many Requests",
  "message": "Rate limit exceeded. Please wait 60 seconds before retrying.",
  "retry_after_seconds": 60
}
```

---

## 6. HTTP Error Status Codes

- `200 OK`: Request succeeded.
- `400 Bad Request`: Malformed JSON or missing required `messages` array.
- `401 Unauthorized`: Missing or invalid Bearer API key.
- `403 Forbidden`: Insufficient scope (e.g. attempting to read private records with public:read key).
- `404 Not Found`: Unrecognized endpoint.
- `429 Too Many Requests`: Rate limit or daily quota reached.
- `500 Internal Server Error`: Server-side processing failure.
- `503 Service Unavailable`: Downstream inference provider temporarily unreachable.


## V2 Phase 1 compatibility

The public model identifier remains `ayushlm-v1`. Existing completion JSON, SSE deltas, citations and stop-generation behavior remain supported. The backend may perform bounded internal review before final delivery when configured eligible providers and request privacy permit. Internal candidates are excluded from visible messages. Errors after visible output use the established interruption protocol. Provider identities remain diagnostics in existing metadata. No provider credentials or caller-selected external destinations are accepted by the client API.

---

## 7. V2.0 Live Voice & Portfolio Integration Readiness

### 7.1 AyushLM Live Voice Scope
The `/v1/voice/status` and `/v1/voice/ws` endpoints are **application-specific features** built for the official AyushLM web interface (`https://ayushlm.pages.dev`). They are governed by strict origin allowlists, 1-global-session concurrency, and Free Tier audio limits, and are **not** a general public developer API promise.

### 7.2 Portfolio Integration Contract (`ayushcmd/portfolio` -> `ayushcmd.me/ai`)
External portfolio sites can integrate either via the **secure embedded iframe route** (`https://ayushlm.pages.dev/embed` — see [docs/developers/embedding.md](embedding.md) for framing policies, live voice delegation, and theme sync) or via a **server-side proxy** (`integrations/examples/nodejs/server-proxy.ts` or `integrations/examples/serverless-proxy/worker.ts`) using a dedicated `public:read` API key:

1. **Create a Restricted Key in Studio:** Open `https://ayushlm.pages.dev/studio` → **API Keys** → create a key named `portfolio-ai-proxy` with **only** the `public:read` scope (never `private:read` or `admin:write`).
2. **Server-Side Environment Variables (Portfolio Host):**
   - `AYUSHLM_API_BASE_URL="https://ayushlm-api.ayushcmd08.workers.dev"`
   - `AYUSHLM_API_KEY="aylm_live_..."` *(server-only secret, never `VITE_*` or `NEXT_PUBLIC_*`)*
   - `AYUSHLM_MODEL="ayushlm-v1"`
3. **Contract Guarantees:**
   - Strictly enforces `visibility = 'public'` at the central D1 gateway; private queries return deterministic abstention.
   - OpenAI-compatible SSE streaming (`POST /v1/chat/completions`, `stream: true`) with `AbortController` client cancellation propagation and `60 req/min` key rate limiting.
   - Owner-only routes (`/v1/admin/*`, `/v1/owner/chat`) reject `public:read` keys with `HTTP 403`.
