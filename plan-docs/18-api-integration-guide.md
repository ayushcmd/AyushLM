# 18 — AyushLM API Integration Guide & Developer Reference

> **API Version:** `v1`  
> **Base URL (Local):** `http://localhost:8787`  
> **Base URL (Production Edge):** `https://api.ayushlm.me`  
> **Authentication:** Bearer Token (`Authorization: Bearer aylm_...`) or Session Cookie (`ayushlm_session`)

---

## 1. Overview & Architecture

AyushLM provides a centralized, high-performance, edge-first API designed to serve personal chat interfaces, the AyushLM Studio admin portal, portfolio websites, and external applications.

### Key Capabilities
- **OpenAI Compatibility:** Drop-in compatibility with the OpenAI Chat Completions standard (`/v1/chat/completions`).
- **Server-Sent Events (SSE):** Streaming response support with low Time-to-First-Token (TTFT).
- **Scope Authorization:** Granular permissions (`public:read`, `private:read`, `admin:write`).
- **Sliding Window Rate Limiting:** Enforces requests-per-minute quotas with standardized `Retry-After` headers.
- **Zero Chat Storage on Server:** Conversations remain client-side (IndexedDB); server remains strictly stateless.

---

## 2. Authentication & API Key Lifecycle

### 2.1 API Key Structure
All programmatic application keys adhere to the format:
```text
aylm_<environment>_<keyId>_<secret>
```
- Example: `aylm_live_9f8a7b6c1234_e2b4c6d8...`
- Keys contain at least 256 bits of cryptographically secure random entropy.
- Stored exclusively as SHA-256 digests in Cloudflare D1. The raw secret is disclosed **exactly once** upon creation.

### 2.2 Header Format
Pass the API key in the standard `Authorization` header:
```http
Authorization: Bearer aylm_live_9f8a7b6c1234_e2b4c6d8...
```

---

## 3. Core API Endpoints

### 3.1 List Models (`GET /v1/models`)
Returns available models.
```bash
curl http://localhost:8787/v1/models
```
**Response (200 OK):**
```json
{
  "object": "list",
  "data": [
    {
      "id": "ayushlm-v1",
      "object": "model",
      "created": 1732454400,
      "owned_by": "ayushcmd",
      "root": "qwen3:0.6b"
    }
  ]
}
```

### 3.2 Chat Completions (`POST /v1/chat/completions`)
OpenAI-compatible chat completion endpoint.

#### Request Body
```json
{
  "model": "ayushlm-v1",
  "messages": [
    { "role": "system", "content": "You are a helpful assistant." },
    { "role": "user", "content": "Which degree and college is Ayush Raj pursuing?" }
  ],
  "stream": false,
  "temperature": 0.2,
  "max_tokens": 512
}
```

#### Response (200 OK)
```json
{
  "id": "chatcmpl-4b92-817a-c7a8",
  "object": "chat.completion",
  "created": 1732454500,
  "model": "ayushlm-v1",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "Ayush Raj is pursuing a B.S. in Computer Science and Data Analytics at IIT Patna, with expected graduation in 2028."
      },
      "finish_reason": "stop"
    }
  ],
  "usage": {
    "prompt_tokens": 142,
    "completion_tokens": 34,
    "total_tokens": 176
  },
  "ayushlm_metadata": {
    "abstained": false,
    "sources": [
      {
        "id": "education-education",
        "heading": "Education > Academic timeline and curriculum",
        "title": "B.S. in CSDA"
      }
    ]
  }
}
```

### 3.3 Public Web Chat (`POST /v1/public/chat`)
Streamlined endpoint designed for browser visitors with zero setup.
```bash
curl -X POST http://localhost:8787/v1/public/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "What projects has Ayush built?"}'
```

---

## 4. Code Integration Examples

### 4.1 Python (Official OpenAI SDK)
```python
from openai import OpenAI

# AyushLM is 100% compatible with the official OpenAI SDK
client = OpenAI(
    base_url="http://localhost:8787/v1",
    api_key="aylm_live_sample_key_secret"
)

response = client.chat.completions.create(
    model="ayushlm-v1",
    messages=[
        {"role": "user", "content": "Tell me about Ayush's CommodityChain project."}
    ],
    temperature=0.2
)

print(response.choices[0].message.content)
```

### 4.2 Python (Streaming with SSE)
```python
from openai import OpenAI

client = OpenAI(
    base_url="http://localhost:8787/v1",
    api_key="aylm_live_sample_key_secret"
)

stream = client.chat.completions.create(
    model="ayushlm-v1",
    messages=[{"role": "user", "content": "What is Ayush Raj's music taste?"}],
    stream=True
)

for chunk in stream:
    content = chunk.choices[0].delta.content or ""
    print(content, end="", flush=True)
print()
```

### 4.3 JavaScript / TypeScript (Fetch API)
```typescript
async function queryAyushLM(prompt: string, apiKey: string) {
  const response = await fetch('http://localhost:8787/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'ayushlm-v1',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2,
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(`AyushLM error (${response.status}): ${JSON.stringify(error)}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}
```

### 4.4 Windows PowerShell
```powershell
$headers = @{
    "Content-Type"  = "application/json"
    "Authorization" = "Bearer aylm_live_sample_key_secret"
}

$body = @{
    model    = "ayushlm-v1"
    messages = @(
        @{ role = "user"; content = "Who is Ayush Raj's favourite superhero?" }
    )
} | ConvertTo-Json

$response = Invoke-RestMethod -Uri "http://localhost:8787/v1/chat/completions" -Method Post -Headers $headers -Body $body
$response.choices[0].message.content
```

---

## 5. Rate Limiting & Error Codes

| Status Code | Meaning | Headers Provided | Solution |
| :---: | :--- | :--- | :--- |
| **400** | Invalid Request Schema | — | Check message format, model name (`ayushlm-v1`), or parameters. |
| **401** | Unauthorized | — | Provide valid API key (`aylm_...`) or session cookie. |
| **403** | Forbidden | — | Key lacks required scope (e.g. attempting to query private records without `private:read`). |
| **429** | Too Many Requests | `Retry-After: <seconds>` | Request quota exceeded. Back off and retry after the specified seconds. |
| **503** | Service Unavailable | — | Local inference server (Ollama) is offline or unreachable. |
