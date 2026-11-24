# 12 — Networking, HTTP Lifecycle & Real-Time Streaming Protocols

> **Focus:** TCP/IP stack, TLS termination, HTTP/1.1 vs HTTP/2/3, request-response lifecycles, Server-Sent Events (SSE) streaming mechanics, backpressure, and client abort signals.

---

## 1. Network Stack & The Edge Request Lifecycle

In modern distributed edge architectures such as AyushLM, network requests traverse multiple protocol layers from the client browser to the serverless edge worker and local inference host:

```mermaid
flowchart TD
    Client["Client (Browser / Curl / SDK)"]
    DNS["DNS Resolution (1.1.1.1 / Cloudflare Edge Anycast)"]
    TLS["TLS 1.3 Handshake (Edge Termination)"]
    Gateway["Edge Gateway (Cloudflare Worker / Hono)"]
    Retrieval["Local D1 Engine (SQLite Retrieval)"]
    Inference["Inference Engine (Ollama / ayushlm-v1)"]

    Client -->|1. Resolve Domain| DNS
    Client -->|2. TCP SYN-ACK + TLS Handshake| TLS
    TLS -->|3. Decrypted HTTP Stream| Gateway
    Gateway -->|4. SQL Query| Retrieval
    Gateway -->|5. HTTP POST /api/chat| Inference
    Inference -->|6. Chunked SSE Stream| Gateway
    Gateway -->|7. Streaming Response (text/event-stream)| Client
```

### 1.1 TCP & TLS Handshake
1. **TCP (Transmission Control Protocol):** Establishes reliable, ordered, error-checked transport over IP via a 3-way handshake (`SYN`, `SYN-ACK`, `ACK`).
2. **TLS 1.3 (Transport Layer Security):** Encrypts transport using modern elliptic-curve Diffie-Hellman ephemeral key exchanges (`ECDHE`). TLS 1.3 reduces the cryptographic handshake from two round trips (TLS 1.2) to **1-RTT** (or **0-RTT** with session resumption), drastically minimizing Time to First Byte (TTFT) across global edge nodes.

### 1.2 Protocol Evolution: HTTP/1.1 vs HTTP/2 vs HTTP/3
- **HTTP/1.1:** Single request-response per TCP connection (or head-of-line blocking when pipelined). Requires connection reuse via `Keep-Alive`.
- **HTTP/2:** Multiplexes multiple bidirectional streams over a single TCP connection using binary framing. Eliminates application-layer head-of-line blocking, but still suffers from TCP packet loss blocking all streams.
- **HTTP/3 (QUIC):** Operates over UDP with native encryption and stream multiplexing. Packet loss in one stream never stalls unrelated streams, providing optimal responsiveness on mobile or lossy wireless networks.

---

## 2. Server-Sent Events (SSE) vs WebSockets vs Long Polling

When serving Large Language Model completions, generation takes several seconds as tokens are predicted sequentially. Choosing the right real-time transport protocol is essential:

| Characteristic | Server-Sent Events (SSE) | WebSockets (`ws://`, `wss://`) | Long Polling |
| :--- | :--- | :--- | :--- |
| **Directionality** | Unidirectional (Server $\to$ Client) | Full Duplex (Bidirectional) | Emulated Bidirectional |
| **Transport Layer** | Standard HTTP/1.1, HTTP/2, HTTP/3 | TCP Connection Upgrade | Repeated HTTP requests |
| **Content-Type** | `text/event-stream` | Binary / UTF-8 Frames | `application/json` |
| **Edge Serverless Support**| Native (Streaming `Response` body) | Complex (Requires Durable Objects)| High overhead / Stateless |
| **Reconnection** | Automatic client reconnect (`retry:`) | Manual client implementation | Inherent in polling loop |
| **Firewall & Proxy** | Standard HTTP traversal | Often filtered or blocked | Standard HTTP traversal |
| **AyushLM Selection** | **Primary Chat Completion Protocol** | Not required for one-way LLM text | Deprecated / Anti-pattern |

### 2.1 Why SSE is the Industry Standard for LLM Inference
In LLM generation, the client transmits an initial prompt **once**, and the server streams tokens continuously until completion. Full-duplex WebSockets introduce stateful connection pinning, edge worker connection limits, and complicated proxy routing, whereas SSE works seamlessly with edge streaming responses.

---

## 3. Server-Sent Events (SSE) Protocol Mechanics

The SSE specification (W3C HTML5 EventSource) dictates a precise plaintext wire format over HTTP.

### 3.1 HTTP Headers
```http
HTTP/1.1 200 OK
Content-Type: text/event-stream
Cache-Control: no-cache, no-transform
Connection: keep-alive
X-Accel-Buffering: no
```
> [!IMPORTANT]
> The header `Cache-Control: no-cache` prevents proxy caching. `X-Accel-Buffering: no` instructs reverse proxies (e.g. Nginx, Cloudflare) not to buffer streaming chunks, guaranteeing immediate delivery to the client.

### 3.2 Wire Framing Format
Every SSE event is terminated by two consecutive newlines (`\n\n`). Lines can contain four standard fields:
```text
event: <custom_event_name>\n
id: <message_id>\n
retry: <reconnect_delay_ms>\n
data: <payload_string>\n\n
```

### 3.3 OpenAI-Compatible SSE Streaming Format in AyushLM
AyushLM's `/v1/chat/completions` streams delta chunks formatted identically to OpenAI API standards:

```text
data: {"id":"chatcmpl-1732456000","object":"chat.completion.chunk","created":1732456000,"model":"ayushlm-v1","choices":[{"index":0,"delta":{"role":"assistant","content":""},"finish_reason":null}]}

data: {"id":"chatcmpl-1732456000","object":"chat.completion.chunk","created":1732456000,"model":"ayushlm-v1","choices":[{"index":0,"delta":{"content":"Ayush"},"finish_reason":null}]}

data: {"id":"chatcmpl-1732456000","object":"chat.completion.chunk","created":1732456000,"model":"ayushlm-v1","choices":[{"index":0,"delta":{"content":" Raj"},"finish_reason":null}]}

data: {"id":"chatcmpl-1732456000","object":"chat.completion.chunk","created":1732456000,"model":"ayushlm-v1","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}

data: [DONE]

```

---

## 4. Backpressure, Flow Control & Client Cancellation

### 4.1 What is Backpressure?
When a fast producer (e.g. inference engine outputting 50 tokens/sec) sends data to a slow consumer (e.g. a mobile device on 3G), unconsumed data accumulates in intermediate network buffers. Without backpressure, server memory swells until exhaustion.

Using the Web Streams API (`ReadableStream`), backpressure is managed automatically:
```typescript
const stream = new ReadableStream({
  async pull(controller) {
    // pull() is invoked only when the consumer has buffer capacity
    const { done, value } = await iterator.next();
    if (done) {
      controller.close();
    } else {
      controller.enqueue(value);
    }
  }
});
```

### 4.2 Handling Client Abort with `AbortSignal`
If a user closes their browser tab or clicks "Stop Generating", the server must cancel generation immediately to save GPU/CPU cycles:

```mermaid
sequenceDiagram
    participant User as Browser Client
    participant Gateway as Hono Gateway
    participant Ollama as Local Ollama Host

    User->>Gateway: POST /v1/chat/completions (Stream)
    Gateway->>Ollama: POST /api/chat (stream=true)
    Ollama-->>Gateway: Chunks 1, 2, 3...
    Gateway-->>User: SSE data: Chunks 1, 2, 3...
    User->>Gateway: AbortController.abort() (TCP RST / Connection Closed)
    Note over Gateway: Gateway detects request.signal.aborted
    Gateway->>Ollama: Cancel upstream fetch request via AbortSignal
    Note over Ollama: Stops GPU generation immediately
```

---

## 5. Client-Side Stream Consumption Pattern

Consuming SSE streams in modern JavaScript using the `Fetch` API and `ReadableStreamDefaultReader`:

```typescript
async function streamAyushLM(prompt: string, onToken: (chunk: string) => void) {
  const controller = new AbortController();

  const response = await fetch("http://127.0.0.1:8787/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer aylm_live_1234567890ab_abcdef..."
    },
    body: JSON.stringify({
      model: "ayushlm-v1",
      messages: [{ role: "user", content: prompt }],
      stream: true
    }),
    signal: controller.signal
  });

  if (!response.ok || !response.body) {
    throw new Error(`HTTP error: ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || ""; // Retain incomplete line

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.replace(/^data:\s*/, "");
      if (data === "[DONE]") return;

      try {
        const parsed = JSON.parse(data);
        const token = parsed.choices?.[0]?.delta?.content;
        if (token) onToken(token);
      } catch (err) {
        // Handle malformed JSON chunk
      }
    }
  }
}
```
