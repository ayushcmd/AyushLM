# 07 — API Design & OpenAI Compatibility

## 1. Overview & Authentication
AyushLM exposes a clean REST API running on Cloudflare Workers (Hono framework).
All protected endpoints require an HTTP Bearer token in the `Authorization` header:

```http
Authorization: Bearer ayush_sk_live_abc123...
```

The gateway extracts the key, computes `SHA-256(key)`, and matches against `api_keys.key_hash`.

---

## 2. API Endpoints

### 2.1 Health Check
- **Path:** `GET /health`
- **Auth:** None (Public)
- **Response:**
```json
{
  "status": "healthy",
  "version": "1.0.0",
  "model": "ayushlm-v1",
  "database": "connected"
}
```

### 2.2 Models List (OpenAI Compatible)
- **Path:** `GET /v1/models`
- **Auth:** Bearer Token
- **Response:**
```json
{
  "object": "list",
  "data": [
    {
      "id": "ayushlm-v1",
      "object": "model",
      "created": 1732435200,
      "owned_by": "ayushcmd",
      "permission": [],
      "root": "qwen3:0.6b"
    }
  ]
}
```

### 2.3 Chat Completions (OpenAI Compatible)
- **Path:** `POST /v1/chat/completions`
- **Auth:** Bearer Token (requires `chat:write` or `public:read` scope)
- **Request Body:**
```json
{
  "model": "ayushlm-v1",
  "messages": [
    { "role": "system", "content": "You are AyushLM..." },
    { "role": "user", "content": "What is Ayush Raj's education background?" }
  ],
  "temperature": 0.3,
  "max_tokens": 192,
  "stream": false
}
```
- **Response Body:**
```json
{
  "id": "chatcmpl-8f3a9e2...",
  "object": "chat.completion",
  "created": 1732435250,
  "model": "ayushlm-v1",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "Ayush Raj is an AI engineering researcher pursuing education at IIT Patna."
      },
      "finish_reason": "stop"
    }
  ],
  "usage": {
    "prompt_tokens": 85,
    "completion_tokens": 18,
    "total_tokens": 103
  }
}
```

---

## 3. Administrative Endpoints (Admin Key Required)

| Method | Endpoint | Description | Scope Required |
| :--- | :--- | :--- | :--- |
| `POST` | `/admin/keys` | Generate a new cryptographically secure API key | `admin:full` |
| `GET` | `/admin/keys` | List all active API keys (metadata only, no secrets) | `admin:full` |
| `DELETE` | `/admin/keys/:id` | Revoke an API key immediately | `admin:full` |
| `GET` | `/admin/knowledge` | List all personal knowledge records (public + private) | `admin:full` |
| `POST` | `/admin/knowledge` | Create a new knowledge record | `admin:full` |
| `PUT` | `/admin/knowledge/:id` | Update an existing knowledge record | `admin:full` |
| `DELETE` | `/admin/knowledge/:id` | Delete a knowledge record | `admin:full` |

---

## 4. Standard Error Format
All errors follow standard RFC 7807 problem details / OpenAI error format:
```json
{
  "error": {
    "message": "Invalid or revoked API key provided.",
    "type": "invalid_request_error",
    "param": null,
    "code": "invalid_api_key"
  }
}
```

| HTTP Status | Error Code | Trigger Condition |
| :--- | :--- | :--- |
| `400 Bad Request` | `invalid_payload` | Malformed JSON or schema validation failure. |
| `401 Unauthorized` | `missing_api_key` | Missing `Authorization: Bearer` header. |
| `403 Forbidden` | `permission_denied` | Key lacks required scope (e.g. public key requesting admin route). |
| `429 Too Many Requests` | `rate_limit_exceeded` | Per-minute request threshold exceeded for API key. |
| `502 Bad Gateway` | `inference_unavailable`| Local Ollama or Cloud Run inference service unresponsive. |
