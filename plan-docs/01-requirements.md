# 01 — System Requirements Specification

## 1. Functional Requirements

### 1.1 Personal Chat Interface
- **FR-1.1 New Chat:** User can start a fresh conversation session, clearing context.
- **FR-1.2 Conversation History:** Recent conversations persisted locally or in user session.
- **FR-1.3 Markdown Rendering:** Responses support headings, lists, code blocks, bold text, and links.
- **FR-1.4 Streaming Support:** Optional Server-Sent Events (SSE) streaming for real-time token display.
- **FR-1.5 Action Controls:** One-click copy response, stop generation mid-flight, and regenerate response.
- **FR-1.6 Responsive UI:** Flawless usability across mobile, tablet, and desktop screens with light/dark theme toggles.
- **FR-1.7 Source Attribution:** Optional inspection of retrieved knowledge record IDs that grounded the answer.

### 1.2 Personal Knowledge Management
- **FR-2.1 Record CRUD:** Add, edit, preview, and soft/hard delete personal knowledge records.
- **FR-2.2 Rich Taxonomy:** Categorization across 25+ domains (identity, education, routine, habits, skills, projects, journal, etc.) with custom tags.
- **FR-2.3 Visibility Classification:** Explicit marking as `public` (portfolio-accessible) or `private` (owner-only).
- **FR-2.4 Portability:** JSON bulk import and export capabilities.
- **FR-2.5 Retrieval Testing:** Interactive search and relevance preview directly within the admin dashboard.

### 1.3 API Key Management
- **FR-3.1 Secure Generation:** Cryptographically generated high-entropy random keys prefixed with `ayush_sk_`.
- **FR-3.2 One-Time Plaintext Display:** Secret key presented only once upon generation; never viewable again.
- **FR-3.3 Hash-Only Persistence:** Gateway stores SHA-256 hashes of keys, preventing plaintext disclosure on database breach.
- **FR-3.4 Scoped Authorization:** Keys assigned fine-grained access scopes (`portfolio:read`, `chat:write`, `admin:full`).
- **FR-3.5 Lifecycle Controls:** Key revocation, optional expiration dates, and per-key rate limits (requests per minute).
- **FR-3.6 Usage Telemetry:** Record `last_used_at` timestamp and cumulative request counter per key.

### 1.4 Developer Inference API
- **FR-4.1 Health Check:** `GET /health` returning service status, database connectivity, and model availability.
- **FR-4.2 Model List:** `GET /v1/models` returning `ayushlm-v1` specifications in standard OpenAI JSON format.
- **FR-4.3 Chat Completions:** `POST /v1/chat/completions` accepting `messages`, `temperature`, `max_tokens`, `stream`.
- **FR-4.4 Standard Authentication:** `Authorization: Bearer <API_KEY>` HTTP header parsing and validation.

---

## 2. Non-Functional Requirements

### 2.1 Security & Privacy
- **NFR-1.1 Least Privilege:** Public API keys can never retrieve records tagged `private`.
- **NFR-1.2 Injection Resistance:** Knowledge records are serialized as read-only JSON data, clearly demarcated from system instructions to prevent prompt injection.
- **NFR-1.3 Safe Secret Handling:** Zero credentials or private personal facts in source code or Git history.
- **NFR-1.4 CORS Hardening:** Permissive CORS enabled for development; restricted allowed origins in production.

### 2.2 Performance & Resource Efficiency
- **NFR-2.1 Low Footprint Inference:** Model memory footprint < 1.0 GB RAM to operate comfortably on an 8 GB development PC alongside OS and browser.
- **NFR-2.2 Minimal Latency:** First-token latency < 1.5s locally for non-streaming completions.
- **NFR-2.3 Scale-to-Zero:** Production container on Cloud Run scales to zero instances during inactivity, incurring $0.00 compute idle charges.

### 2.3 Reliability & Truthfulness
- **NFR-3.1 Grounded Abstention:** Model outputs helpful uncertainty messages when asked personal facts absent from the knowledge base, rather than fabricating details.
- **NFR-3.2 Deterministic Safety:** Deterministic responses for high-confidence identity and project-inventory queries where generative variability is unnecessary.
- **NFR-3.3 Provider Resiliency:** Capability-aware multi-provider fallback (`ollama` <-> `groq`), atomic D1 free-tier quota reservation, and clean mid-stream interruption Retry handling without splicing partial answers.
- **NFR-3.4 External Privacy Boundaries:** Fail-closed external controls ensuring `private` records and owner personal history never transmit to remote providers.
