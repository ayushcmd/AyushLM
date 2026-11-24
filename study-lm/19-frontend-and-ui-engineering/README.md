# 19 — Modern Frontend Engineering, React 19 & Graphite Glass UI

> **Focus:** React 19 mechanics, Fiber reconciliation, browser rendering pipeline, GPU-accelerated glassmorphism, Web Streams SSE ingestion, client-side security, and accessibility.

---

## 1. Architectural Paradigms: Client-Side Single Page Application (SPA) for AI Services

When designing **AyushLM Studio & Chat**, we evaluated two primary web application architectures:

```mermaid
flowchart TD
    subgraph SSR["Server-Side Rendered / Full-Stack (Next.js / Remix)"]
        ServerRender["Server Computes HTML on Every Route"]
        ServerDB["Server-Side Session Store / Server-Side Chats"]
        NodeRuntime["Requires 24/7 Node.js Server or Edge Compute"]
        PrivacyRisk["Chat Transcripts Stored or Routed through Cloud Servers"]
    end

    subgraph SPA["Pure Client-Side SPA (Vite + React 19 + IndexedDB)"]
        StaticDeploy["Static HTML/JS/CSS on Edge CDN ($0/mo)"]
        LocalIDB["Local IndexedDB: Zero Server-Side Chat Persistence"]
        ClientStream["Direct Client-to-Gateway Streaming via Web Streams"]
        PrivacyShield["100% Client Privacy: Transcripts Never Leave Device"]
    end
```

### 1.1 Architectural Rationale (ADR-011)
As formalized in **ADR-011**, AyushLM employs a single unified **Vite + React 19** Single Page Application in `apps/web`:
1. **Zero Server Persistence:** Personal chat history is persisted exclusively on the client's machine using IndexedDB (`ayushlm_chat_v1`). An edge SSR server would create an unnecessary data processor boundary.
2. **Cost & Portability:** Static Vite bundles deploy to Cloudflare Pages or any static edge bucket at **$0.00/month**.
3. **Decoupled Gateway:** The frontend communicates with the Hono API gateway over standard REST and Server-Sent Events (SSE), enabling the exact same API to power future mobile apps, CLI utilities, and third-party integrations.

---

## 2. React 19 Core Mechanics & Fiber Architecture

React is a declarative, component-driven UI library that abstracts direct Document Object Model (DOM) manipulation through an in-memory representation known as the **Virtual DOM** and the **Fiber architecture**.

### 2.1 The Virtual DOM & Reconciliation Complexity
Direct DOM manipulations (e.g., `document.createElement`, `node.appendChild`) are computationally expensive because they trigger browser reflows and repaints.  
React minimizes DOM mutations by comparing two Virtual DOM trees. The general tree edit distance problem has a computational complexity of:
$$\mathcal{O}(N^3)$$
where $N$ is the number of nodes in the tree. For a tree with 1,000 elements, $\mathcal{O}(N^3) = 1,000,000,000$ operations—far too slow for 60 FPS (16.6 ms/frame) rendering.

React solves this using a **heuristic reconciliation algorithm** that operates in:
$$\mathcal{O}(N)$$
by relying on two core assumptions:
1. **Different Types Produce Different Trees:** Two elements of different HTML tag types (e.g. `<div>` vs `<span>`) will produce completely different trees. React destroys the old subtree and builds a new one from scratch.
2. **Keys Identify Stable Identity:** Child elements with stable `key` attributes allow React to track identity across reorders, insertions, and deletions without unmounting the component instances.

### 2.2 The Fiber Tree & Double Buffering
Every React component instance corresponds to a **Fiber node** containing:
- `tag`: Component type (FunctionComponent, HostComponent, etc.).
- `memoizedState`: Linked list of hook states (`useState`, `useEffect`).
- `child`, `sibling`, `return`: Pointers forming a singly-linked tree structure.
- `alternate`: Pointer to the work-in-progress or current counterpart.

React executes updates in two distinct phases:

```mermaid
sequenceDiagram
    participant User as User Event / SSE Token
    participant Render as 1. Render Phase (Concurrent & Interruptible)
    participant WorkInProgress as Work-In-Progress Fiber Tree
    participant Commit as 2. Commit Phase (Synchronous)
    participant DOM as Real Browser DOM

    User->>Render: State Update / Stream Delta
    Note over Render,WorkInProgress: Fiber nodes cloned to alternate<br/>Diffing calculated without touching DOM
    Render->>WorkInProgress: Builds updated tree
    WorkInProgress->>Commit: Tree ready for commit
    Note over Commit,DOM: Synchronous mutation:<br/>Swaps 'current' pointer to alternate<br/>Applies mutations in one atomic step
    Commit->>DOM: Updates real DOM elements
    DOM-->>User: Screen repainted at 60 FPS
```

- **Render Phase (Asynchronous / Interruptible):** Traverses the fiber tree, evaluates component functions, and computes changes without mutating the real DOM. If higher-priority input arrives, React can yield control back to the browser.
- **Commit Phase (Synchronous):** Takes the effect list and atomically applies DOM insertions, updates, and deletions, swapping the `current` fiber pointer to the completed `workInProgress` tree.

---

## 3. Browser Rendering Engine Pipeline & Glassmorphism Physics

Understanding how the browser converts HTML, CSS, and JavaScript into pixels on screen is critical for building performant glassmorphic user interfaces.

### 3.1 The Critical Rendering Path
1. **DOM Tree Construction:** Raw HTML bytes are parsed into tokens, nodes, and the Document Object Model.
2. **CSSOM Tree Construction:** CSS rules are parsed into the CSS Object Model.
3. **Render Tree Generation:** The DOM and CSSOM are combined, filtering out non-rendered nodes (e.g., `<head>`, elements with `display: none`).
4. **Layout (Reflow):** Computes the exact geometry (coordinates $x, y$, width, height) of every visible box on the viewport.
5. **Paint:** Fills pixels with text, colors, images, borders, and shadows into distinct bitmap layers.
6. **Compositing:** The GPU stacks multiple layers together onto the screen according to their z-order and opacity.

### 3.2 Glassmorphism Physics & GPU Offloading
Glassmorphic design relies on blurred backdrops, translucency, and subtle edge lighting:

```css
.graphite-glass {
  background: rgba(18, 18, 20, 0.75);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow: 0 8px 32px 0 rgba(0, 0, 0, 0.37);
}
```

#### Why `backdrop-filter` Can Cause Frame Drops
`backdrop-filter: blur(...)` requires the browser to:
1. Capture all painted content behind the target element into an offscreen framebuffer.
2. Apply a multi-pass Gaussian blur filter across pixels:
   $$G(x, y) = \frac{1}{2\pi\sigma^2} e^{-\frac{x^2 + y^2}{2\sigma^2}}$$
3. Composite the blurred framebuffer back into the rendering pipeline before rendering the element's own contents.

If executed on the CPU during high-frequency token streaming, this can cause frame rates to collapse below 20 FPS.  
**Optimization Applied in AyushLM:**
- We isolate glass cards using dedicated compositing layers:
  ```css
  will-change: transform;
  transform: translateZ(0);
  ```
  This forces the browser to promote the glass panel to a dedicated GPU texture layer, avoiding expensive software reflows on the main thread.

---

## 4. The AyushLM Graphite Glass Design System

AyushLM V1.0 features a custom **Graphite Glass (70% Glass + 30% Minimal)** design system:

| Token | CSS Variable | Light Theme | Dark Theme | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `bg-primary` | `--bg-primary` | `#F8F9FA` | `#0A0A0C` | Viewport background |
| `surface-base` | `--surface-base` | `rgba(255,255,255,0.85)` | `rgba(18,18,22,0.75)` | Main card surface |
| `surface-overlay`| `--surface-overlay`| `rgba(240,242,245,0.75)` | `rgba(28,28,34,0.65)` | Sidebar / Popovers |
| `border-glass` | `--border-glass` | `rgba(0,0,0,0.08)` | `rgba(255,255,255,0.08)`| Subtle specular borders |
| `text-primary` | `--text-primary` | `#111827` | `#F3F4F6` | High contrast headings |
| `text-secondary`| `--text-secondary`| `#4B5563` | `#9CA3AF` | Supporting descriptions |
| `accent` | `--accent` | `#2563EB` | `#3B82F6` | Interactive focus / badges |

### 4.1 Accessibility & WCAG 2.1 AA Compliance
Glassmorphism often fails accessibility standards when white text is placed on low-contrast blurred backdrops.  
AyushLM guarantees compliance with **WCAG 2.1 Level AA**:
- Minimum contrast ratio for normal body text: **$4.5:1$**.
- Minimum contrast ratio for large text and UI components: **$3.0:1$**.
- Calculated contrast of `--text-primary` on `--surface-base`: **$14.2:1$** (Dark) and **$16.8:1$** (Light), far exceeding the required threshold.

---

## 5. Real-Time Client Streaming & SSE Ingestion

LLM responses are served over Server-Sent Events (`text/event-stream`). The browser client must process incoming byte chunks in real-time, append text progressively, and support user-initiated cancellation.

```mermaid
flowchart LR
    Network["Network Stream (SSE Chunks)"] --> Fetch["fetch('/v1/chat/completions')"]
    Fetch --> BodyStream["response.body.getReader()"]
    BodyStream --> Decoder["TextDecoder({ stream: true })"]
    Decoder --> LineBuffer["Split by '\\n\\n' & Parse 'data: '"]
    LineBuffer --> StateUpdate["React State (Accumulated Message)"]
    StateUpdate --> UI["Auto-scrolling Virtualized Message List"]
```

### 5.1 The Web Streams Ingestion Pattern
Unlike WebSockets or long polling, the Fetch API provides direct access to the raw HTTP stream via `ReadableStreamDefaultReader`:

```typescript
export async function streamChatCompletion(
  payload: ChatCompletionRequest,
  onDelta: (token: string) => void,
  signal: AbortSignal
): Promise<ChatCompletionResult> {
  const response = await fetch('/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, stream: true }),
    signal,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || `HTTP error ${response.status}`);
  }

  // Handle immediate JSON abstention fallback
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = await response.json();
    const content = data.choices[0]?.message?.content || '';
    onDelta(content);
    return { content, citations: data.citations || [] };
  }

  // Stream processing
  const reader = response.body!.getReader();
  const decoder = new TextDecoder('utf-8');
  let accumulated = '';
  let citations: Citation[] = [];
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || ''; // Keep incomplete trailing fragment

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(':')) continue; // Ignore keep-alives

        if (trimmed.startsWith('data: ')) {
          const jsonStr = trimmed.slice(6);
          if (jsonStr === '[DONE]') break;

          try {
            const parsed = JSON.parse(jsonStr);
            const delta = parsed.choices?.[0]?.delta?.content || '';
            if (delta) {
              accumulated += delta;
              onDelta(delta);
            }
            if (parsed.citations) {
              citations = parsed.citations;
            }
          } catch {
            // Partial JSON chunk; continue buffering
          }
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  return { content: accumulated, citations };
}
```

### 5.2 Stream Cancellation Mechanics
When a user clicks **"Stop Generating"**, the client aborts the operation using `AbortController`:
```typescript
const abortController = new AbortController();
streamChatCompletion(payload, onDelta, abortController.signal);

// On Stop button click:
abortController.abort();
```
This triggers an immediate TCP `RST` (or HTTP/2 `RST_STREAM`) packet to the server, closing the upstream connection to Ollama and preventing wasted GPU/CPU compute cycles.

---

## 6. Frontend Security & Defensive Engineering

Frontend applications are exposed to unique attack vectors that must be defended against in client architecture:

### 6.1 Cross-Site Scripting (XSS) Defense
If an LLM response contains adversarial HTML or JavaScript (e.g. `<script>stealTokens()</script>` or `<img src=x onerror=alert(1)>`), rendering it via `dangerouslySetInnerHTML` would allow arbitrary script execution in the context of the user's session.
- **AyushLM Defense:** All markdown rendering parses tokens into an Abstract Syntax Tree (AST), escaping raw HTML elements and permitting only safe visual tags (`<p>`, `<code>`, `<pre>`, `<blockquote>`, `<ul>`, `<li>`).
- **External Links:** All links inside assistant messages enforce `target="_blank"` and `rel="noopener noreferrer"` to prevent the opened page from accessing `window.opener`.

### 6.2 Client-Side Environment Isolation & Secret Hygiene
In modern bundlers like Vite, all variables prefixed with `VITE_` are inlined into the client JavaScript bundle during `npm run build`.
- **Golden Rule:** Never expose private API keys, database credentials, or owner master secrets inside frontend `.env` files.
- In AyushLM, owner authentication is performed via server-side PBKDF2 hash verification over an authenticated session cookie or explicit admin bearer header. Zero administrative secrets exist in client code.

### 6.3 Namespace Isolation in Browser Storage
AyushLM supports both guest visitors and the authenticated owner. To prevent personal owner conversation transcripts from leaking to guest sessions on a shared machine:
- The IndexedDB store categorizes threads by `namespace`: `'guest'` vs `'owner'`.
- Logging in as owner switches active store querying to the `'owner'` partition.
- Logging out clears in-memory state and locks access to owner conversation threads.

---

## 7. Verification & Automated Visual Testing

To guarantee that the frontend renders properly across viewport sizes and states, AyushLM employs a Playwright automated screenshot test harness (`scripts/capture_screenshots.mjs`):

```mermaid
flowchart LR
    DevServer["Vite Dev Server (localhost:5173)"] --> Playwright["Playwright Chromium Runner"]
    Playwright --> Viewport["Set Viewports (1440x900 Desktop, 375x812 Mobile)"]
    Viewport --> Capture["Capture High-DPI PNGs"]
    Capture --> ScreenshotDir["plan-docs/screenshots/ (15 Verified PNGs)"]
```

Visual verification confirms:
1. `01_splash_screen.png`: Branded entry screen with responsive typography.
2. `02_chat_empty.png`: Suggestion prompts and graphite glass composer.
3. `03_chat_active_stream.png`: Real-time streaming token animation and Stop button.
4. `04_chat_citations.png`: Verifiable source citation pills linking to ground truth.
5. `05_mobile_drawer.png`: Touch-friendly sliding navigation drawer on 375px viewports.
6. `06_login_modal.png` through `15_studio_system.png`: Studio management views.

---

## 8. Summary of Engineering Takeaways

1. **State Isolation:** Decoupling chat UI from server persistence via client-side IndexedDB ensures zero server costs and absolute user privacy.
2. **GPU Promotion:** Using `will-change: transform` and CSS custom properties prevents heavy `backdrop-filter` operations from degrading streaming frame rates.
3. **Stream Robustness:** SSE ingestion must gracefully handle chunk fragmentation, `TextDecoder` multi-byte boundaries, and immediate JSON abstention fallbacks.
4. **Security by Default:** Client-side markdown renderers must treat all LLM outputs as untrusted user input, preventing stored XSS attacks.
