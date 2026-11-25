# 07 — API Design & Centralized Edge Gateway

## 1. Overview & Authentication Model

AyushLM V1.0 exposes a centralized, edge-deployed API gateway running on Cloudflare Workers and Node.js using the **Hono** framework.

### 1.1 Caller Contexts & Authentication Tiers
1. **Public Anonymous Visitors:**
   - No credentials required for public read endpoints (`GET /health`, `POST /v1/public/chat`, `POST /v1/chat/completions` with public facts).
   - Enforced rate limit: 20 requests / minute per client IP.
   - Access scope: `public:read`.
2. **Authenticated API Key Consumers:**
   - Provided via standard header: `Authorization: Bearer aylm_<env>_<keyId>_<secret>`.
   - $O(1)$ database prefix lookup on `key_prefix`, verified against SHA-256 `key_hash` using constant-time comparison.
   - Enforced rate limit: Configurable per key (default 60 requests / minute).
   - Access scope: `public:read`, `private:read`, or `admin:write`.
3. **Authenticated Administrative Owner (Ayush Raj):**
   - Provided via secure HTTP-only session cookie (`ayushlm_owner_session`) or Bearer token.
   - Managed via `POST /auth/login` (PBKDF2 HMAC-SHA-256 with 100,000 iterations).
   - Enforced rate limit: 120 requests / minute.
   - Access scope: Full administrative access (`admin:write`, `private:read`, `public:read`).

---

## 2. Authentication & Session Endpoints

### 2.1 Owner Login
- **Path:** `POST /auth/login`
- **Auth:** Public
- **Request Body:**
  ```json
  { "password": "master-owner-password" }
  ```
- **Response (`200 OK`):**
  Sets `Set-Cookie: ayushlm_owner_session=<token>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=86400`
  ```json
  {
    "success": true,
    "session": {
      "sessionId": "sess_abcdef123456",
      "expiresAt": "2026-11-25T20:00:00.000Z",
      "token": "64_char_hex_token"
    }
  }
  ```

### 2.2 Owner Session Verification
- **Path:** `GET /auth/session`
- **Auth:** Owner Session Cookie or Bearer Token
- **Response (`200 OK`):**
  ```json
  {
    "authenticated": true,
    "role": "owner",
    "expiresAt": "2026-11-25T20:00:00.000Z"
  }
  ```

### 2.3 Owner Logout
- **Path:** `POST /auth/logout`
- **Auth:** Owner Session Cookie or Bearer Token
- **Response (`200 OK`):**
  Clears session cookie and deletes session row from D1 database.

---

## 3. OpenAI-Compatible & Chat Endpoints

### 3.1 Model Catalog
- **Path:** `GET /v1/models`
- **Auth:** Public / Optional Bearer
- **Response (`200 OK`):**
  ```json
  {
    "object": "list",
    "data": [
      {
        "id": "ayushlm-v1",
        "object": "model",
        "created": 1732456000,
        "owned_by": "ayushcmd",
        "permission": [],
        "root": "ayushlm-v1"
      }
    ]
  }
  ```

### 3.2 Chat Completions (JSON & SSE Streaming)
- **Path:** `POST /v1/chat/completions`
- **Auth:** Public / API Key / Owner
- **Request Body:**
  ```json
  {
    "model": "ayushlm-v1",
    "messages": [
      { "role": "system", "content": "You are AyushLM..." },
      { "role": "user", "content": "Where did Ayush Raj study?" }
    ],
    "temperature": 0.3,
    "max_tokens": 256,
    "stream": false
  }
  ```
- **Response (`200 OK`, `stream: false`):**
  ```json
  {
    "id": "chatcmpl-1732456000000",
    "object": "chat.completion",
    "created": 1732456000,
    "model": "ayushlm-v1",
    "choices": [
      {
        "index": 0,
        "message": {
          "role": "assistant",
          "content": "Ayush Raj is pursuing an Executive M.Tech in Artificial Intelligence and Data Science Engineering at IIT Patna."
        },
        "finish_reason": "stop"
      }
    ],
    "usage": {
      "prompt_tokens": 120,
      "completion_tokens": 25,
      "total_tokens": 145
    }
  }
  ```
- **Streaming Response (`200 OK`, `stream: true`, `text/event-stream`):**
  Yields OpenAI-formatted delta chunks ending with `data: [DONE]\n\n`.

### 3.3 Specialized Chat Routes
- **`POST /v1/public/chat`**: Dedicated visitor endpoint with grounded public retrieval and metadata.
- **`POST /v1/owner/chat`**: Dedicated owner endpoint (`requireOwner()`) unlocking private records and unfiltered personal intelligence queries.

---

## 4. Administrative Endpoints (Owner Authentication Required)

All administrative endpoints require active owner session or `admin:write` API key scope.

### 4.1 API Key Management
| Method | Path | Description | Scope |
| :--- | :--- | :--- | :--- |
| `GET` | `/v1/admin/api-keys` | List all API keys (masked prefixes, metadata, rate limits) | `admin:write` |
| `POST` | `/v1/admin/api-keys` | Generate new API key (discloses full key exactly once) | `admin:write` |
| `POST` | `/v1/admin/api-keys/:id/revoke` | Revoke key immediately (`is_active = 0`) | `admin:write` |
| `POST` | `/v1/admin/api-keys/:id/rotate` | Atomically revoke existing key and issue replacement | `admin:write` |

### 4.2 Knowledge Management
| Method | Path | Description | Scope |
| :--- | :--- | :--- | :--- |
| `GET` | `/v1/admin/knowledge` | List knowledge records with pagination & category filters | `admin:write` |
| `GET` | `/v1/admin/knowledge/:id` | Fetch single record with tags and aliases | `admin:write` |
| `POST` | `/v1/admin/knowledge` | Create new knowledge record (defaults to `private`) | `admin:write` |
| `PUT` | `/v1/admin/knowledge/:id` | Update record, incrementing version and fingerprint | `admin:write` |
| `DELETE` | `/v1/admin/knowledge/:id` | Soft-archive record (`access_level = 'archived'`) | `admin:write` |
| `GET` | `/v1/admin/knowledge/sources` | List registered knowledge sources and sync status | `admin:write` |

### 4.3 Analytics & Telemetry
| Method | Path | Description | Scope |
| :--- | :--- | :--- | :--- |
| `GET` | `/v1/admin/analytics/overview`| Summary metrics (total requests, 24h requests, avg latency) | `admin:write` |
| `GET` | `/v1/admin/analytics/logs` | Query non-sensitive `request_logs` (status, latency, scope) | `admin:write` |

### 4.4 Multi-Provider Inference Management (Owner-Only, Phase 5B)
| Method | Path | Description | Scope |
| :--- | :--- | :--- | :--- |
| `GET` | `/v1/admin/inference` | Inspect masked Groq key status, routing settings, provider capabilities/health, free-tier budgets & telemetry | Owner Session Only (`requireOwner`) |
| `PUT` | `/v1/admin/inference/settings` | Update `routing_mode`, `fallback_enabled`, `groq_enabled`, `allow_public_knowledge_external` (rejects `allow_private_external: true` with `403`) | Owner Session Only (`requireOwner`) |

---

## 5. Rate Limiting & Standards Compliance

The gateway enforces atomic sliding-window rate limiting in Cloudflare D1.

### 5.1 Standard Response Headers
On every request:
```http
X-RateLimit-Limit: 60
X-RateLimit-Remaining: 59
```

When rate limit is exceeded (`HTTP 429 Too Many Requests`):
```http
HTTP/1.1 429 Too Many Requests
Content-Type: application/json
Retry-After: 45
X-RateLimit-Limit: 60
X-RateLimit-Remaining: 0
```
```json
{
  "error": {
    "message": "Rate limit exceeded. Try again in 45 seconds.",
    "type": "rate_limit_error",
    "code": "rate_limit_exceeded",
    "param": null
  }
}
```

---

## Phase 5 Chat Gateway Guarantees
- `/v1/chat/completions`, `/v1/public/chat`, and `/v1/owner/chat` all share unified planning via `planHybridResponse()` (`apps/gateway/src/intelligence/router.ts`), returning deterministic metadata (`route`, `citations`, `usage`, latency timings) and enforcing `validateAndSanitizeResponse()` / `StreamingResponseSanitizer`.
- Client requests may pass bounded `temperature` and `max_tokens` overrides (forwarded cleanly by Studio Playground and clamped at `<= 512` completion tokens in `prompt.ts`).
- Cookie-authenticated mutating routes require valid same-origin / `Sec-Fetch-Site` validation via `middleware/csrf.ts`, whereas `Authorization: Bearer aylm_...` API requests remain cleanly exempt.
