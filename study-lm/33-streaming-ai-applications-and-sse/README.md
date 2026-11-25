# Chapter 33 — Streaming AI Applications & Server-Sent Events (SSE)

> **Phase 7 Curriculum Chapter** | Track: `study-lm/`  
> **Grounded Code:** [routes/chat.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/gateway/src/routes/chat.ts), [client.ts](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/web/src/services/client.ts), [ayushlm-widget.js](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/integrations/widget/ayushlm-widget.js)

---

## 1. Why Streaming Matters for Conversational AI

Generating long responses with Large Language Models takes time. A complete 200-word response might take 2.5 seconds to compute.

If the application waits for the entire text before rendering:
- The user stares at a blank screen or loading spinner for 2.5 seconds.
- Perceived latency feels high and unresponsive.

With **token streaming**:
- The first token is emitted in **320 ms** (Time-to-First-Token, or TTFT).
- The user begins reading immediately while subsequent tokens are generated and transmitted.
- Perceived responsiveness improves by **80%**.

---

## 2. Protocol Comparison: SSE vs. WebSockets vs. Polling

| Feature | Server-Sent Events (SSE) | WebSockets | HTTP Long-Polling |
| :--- | :---: | :---: | :---: |
| **Transport** | Standard HTTP/1.1 or HTTP/2 | Upgraded TCP Socket | Repeated HTTP Requests |
| **Direction** | Unidirectional (Server -> Client) | Bidirectional (Full Duplex) | Repeated polling |
| **Edge Compatibility** | Native on Cloudflare Workers | Requires connection tracking | High overhead |
| **Proxy & Firewall Traversal** | Seamless (Standard HTTPS) | Sometimes blocked by corporate proxies | High latency |
| **Reconnection** | Built-in browser reconnection | Manual handling required | Inefficient |
| **Verdict for AI Chat** | **Industry Standard (Adopted)** | Overkill for request-response chat | Deprecated |

---

## 3. The Server-Sent Events (SSE) Wire Format

An SSE stream consists of UTF-8 text framed by standard double-newline delimiters:

```http
HTTP/1.1 200 OK
Content-Type: text/event-stream
Cache-Control: no-cache
Connection: keep-alive

data: {"id":"chatcmpl-123","choices":[{"delta":{"role":"assistant","content":"Ayush"}}]}

data: {"id":"chatcmpl-123","choices":[{"delta":{"content":" Raj is"}}]}

data: {"id":"chatcmpl-123","choices":[{"delta":{},"finish_reason":"stop"}]}

data: [DONE]

```

### Key Elements of the AyushLM Implementation:
1. **Metadata Chunk (Chunk 0):** Carries citations, routing decisions, intent, and active model identifier without delaying subsequent content chunks.
2. **Delta Chunks:** Carries incremental text deltas (`delta.content`).
3. **Termination Signal:** The standard OpenAI `data: [DONE]` payload signals stream completion cleanly.

---

## 4. Edge-Safe Stream Processing & Sanitization

Streaming directly from an LLM to a client introduces safety challenges. What if the model emits a forbidden prompt leak or ungrounded claim?

AyushLM solves this using a **Sliding Window Streaming Sanitizer** (`StreamingResponseSanitizer`):
```text
  Raw LLM Tokens ──> [ Prefix Buffer (84 chars) ] ──> [ Tail Window (96 chars) ] ──> Safe Client SSE
```
1. **Prefix Buffer:** Holds the initial ~84 characters to intercept and rewrite first-person impersonation ("I am Ayush Raj" -> "Ayush Raj is") before tokens reach the browser.
2. **Tail Window:** Scrubs residual prompt leakages and internal system delimiter tags before closing the stream.

---

## 5. Client-Side Chunk Decoding & Cancellation

### Consuming SSE via `ReadableStreamDefaultReader`:
```typescript
const response = await fetch(url, { method: 'POST', body, signal: abortController.signal });
const reader = response.body.getReader();
const decoder = new TextDecoder();
let buffer = '';

while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  buffer += decoder.decode(value, { stream: true });

  const lines = buffer.split('\n');
  buffer = lines.pop() || ''; // Keep partial line

  for (const line of lines) {
    if (line.startsWith('data: ')) {
      const payload = line.slice(6).trim();
      if (payload === '[DONE]') return;
      const parsed = JSON.parse(payload);
      onToken(parsed.choices[0]?.delta?.content || '');
    }
  }
}
```

### Edge Cancellation via `AbortController`:
When the user clicks **Stop Generating**, the frontend aborts the fetch request. The Cloudflare Worker catches `c.req.raw.signal.aborted` and immediately terminates upstream Groq streaming, conserving token quotas and network bandwidth.

---

## 6. Summary & Key Takeaways

1. **TTFT Over Total Time:** Streaming optimizes user perception; fast first tokens make conversational interactions feel instantaneous.
2. **SSE is the Right Tool:** Simple, stateless, HTTP-native streaming without WebSocket connection overhead.
3. **Always Support Abort:** Clients must be able to cancel in-flight streams to prevent runaway token costs.
