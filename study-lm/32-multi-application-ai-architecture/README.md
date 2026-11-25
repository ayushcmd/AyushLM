# Chapter 32 — Multi-Application AI Architecture & Embeddable Systems

> **Phase 7 Curriculum Chapter** | Track: `study-lm/`  
> **Grounded Code:** [integrations/widget/ayushlm-widget.js](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/integrations/widget/ayushlm-widget.js), [plan-docs/44-multi-site-integration-architecture.md](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/44-multi-site-integration-architecture.md)

---

## 1. Centralized vs. Decentralized Personal AI Architectures

When a developer or researcher builds multiple digital applications (such as a personal portfolio, a blog, an academic resume, and a technical wiki), an architectural decision arises:

```text
Decentralized Approach (Anti-Pattern):
  [Portfolio] ──> Embedded Static JSON Knowledge
  [Blog]      ──> Hardcoded Chatbot Prompts
  [Wiki]      ──> Independent Cloud AI Assistant
  * Result: Knowledge drifts, high maintenance, duplicate API costs, fragmented security.

Centralized Service Model (AyushLM Architecture):
  [Portfolio] ──┐
  [Blog]      ──┼──> [AyushLM Centralized API] ──> [Cloudflare D1: Single Source of Truth]
  [Wiki]      ──┘
  * Result: Zero drift, centralized updates, unified telemetry, robust single-point security.
```

### Architectural Benefits:
1. **Single Source of Truth:** Knowledge modifications made via the owner Studio or Git Markdown ingestion instantly propagate to all connected web properties.
2. **Unified Edge Rate Limiting:** Coordinated sliding-window protection prevents distributed abuse attacks.
3. **Consistent Conversational Identity:** Ensures identical guardrails, tone, and accuracy across every surface.

---

## 2. Granular Machine Authorization & Scopes

In a multi-application topology, each external client is assigned an independent API key with strict principle-of-least-privilege scopes:

```text
Structured Key Format:
aylm_{env}_{keyId}_{secret}
 │      │      │       └── 128-bit Cryptographic CSPRNG Secret (SHA-256 hashed at rest)
 │      │      └────────── Key Identifier for O(1) B-Tree lookup
 │      └───────────────── Environment: live, test, dev
 └──────────────────────── Structured Key Prefix
```

### Scope Isolation:
- `public:read`: Allowed to query verified public facts about Ayush Raj. Private personal data is strictly filtered at the SQL query layer.
- `private:read`: Reserved for owner tools. Unlocks personal private records.
- `admin:write`: Reserved for administrative tasks (e.g., knowledge updates, key rotation).

---

## 3. Embeddable Widget Engineering

Integrating an AI chat experience into third-party websites presents unique frontend engineering challenges:

### Comparison of Embedding Technologies:
| Embedding Technique | Pros | Cons | Verdict in AyushLM |
| :--- | :--- | :--- | :--- |
| **iframe** | Total CSS/JS isolation | Rigid dimensions, bad mobile ergonomics, slow load | Rejected for chat bubble |
| **Shadow DOM** | Native DOM/CSS encapsulation | Minor complexity in styling inheritance | Optional |
| **Zero-Dependency Scoped IIFE** | $< 15\text{ kB}$, zero bundle dependencies, instant injection, responsive mobile overlay | Requires unique class prefixes (`aylm-*`) | **Adopted (`ayushlm-widget.js`)** |

### Implementation Highlights of `ayushlm-widget.js`:
1. **Zero External Dependencies:** Built with pure vanilla JavaScript and native DOM manipulation. No React, Vue, or Tailwind runtime overhead injected into the host page.
2. **Graphite & Zinc Design Tokens:** Matches the host website's dark mode aesthetic without font clashes.
3. **SSE Streaming Support:** Native parser for `text/event-stream` using the standard `ReadableStreamDefaultReader` API.
4. **Lifecycle Hooks:** Supports programmatic open, close, send, and message event listeners for deep host page integration.

---

## 4. Cross-Origin Resource Sharing (CORS) & Content Security Policy (CSP)

When embedding widgets across different domains, edge gateways must enforce explicit security boundaries:

```typescript
// Explicit origin validation in Hono Gateway
const origin = c.req.header('Origin');
if (origin && isAllowedOrigin(origin, env)) {
  c.header('Access-Control-Allow-Origin', origin);
  c.header('Access-Control-Allow-Credentials', 'true');
  c.header('Vary', 'Origin');
}
```

### Host Page CSP Requirements:
To allow the widget to connect to the AyushLM gateway, the host page's CSP header simply permits:
```http
Content-Security-Policy: connect-src 'self' https://ayushlm-api.ayushcmd08.workers.dev;
```

---

## 5. Summary & Key Takeaways

1. **Centralize Knowledge, Distribute Interfaces:** Maintain one authoritative database while publishing lightweight client interfaces everywhere.
2. **Defend the Perimeter:** Use scoped Bearer tokens to protect API endpoints and prevent client-side credential exposure.
3. **Lightweight Embeds:** High-performance web widgets must have zero dependencies and respect the host document's DOM hierarchy.
