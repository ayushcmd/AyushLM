# Privacy & Data Handling Policy

**AyushLM** is engineered around strict separation between public personal knowledge, private personal records, and external AI inference providers.

## 1. Public vs. Private Knowledge Boundaries

- **Default to Private:** Knowledge records in Cloudflare D1 default to `visibility = 'private'`.
- **SQL-Level Isolation:** Public chat, Developer API keys (`public:read`), and AyushLM Live Voice are strictly restricted at the SQL query layer (`visibility = 'public'`). Private records (`visibility = 'private'`) are structurally unreachable from public endpoints and are **never** transmitted to external AI providers (Groq, Google Gemini, or OpenRouter).
- **Owner Scope:** Authenticated owner sessions (`/v1/owner/chat`, `/studio`) can query private records locally in D1, while external synthesis for private queries remains fail-closed (`allowPrivateDataExternal = false`).

## 2. External AI Provider Processing

| Provider / Feature | Permitted Scope | Restrictions & Retention Notes |
| :--- | :--- | :--- |
| **Groq Cloud** (`gpt-oss-20b` / `120b`) | General conversation & owner-authorized public knowledge excerpts (`GROQ_ALLOW_PUBLIC_KNOWLEDGE=true`) | Private records and credentials are scrubbed/blocked. Governed by Groq's Terms of Use and Data Controls. |
| **Google Gemini Text** (`gemini-3.1-flash-lite`) | Eligible general conversation & fallback only (`GEMINI_ALLOW_PUBLIC_KNOWLEDGE=false`) | Does **not** receive personal knowledge excerpts or owner conversation history. |
| **Google Gemini Live Voice** (`gemini-3.8-live`) | Real-time voice conversations & relevant public knowledge excerpts (`VOICE_ALLOW_PUBLIC_KNOWLEDGE=true`) | Separate from text flags. **Free Tier:** Under Google's Free Tier terms, submitted audio and context may be used by Google to improve its products. |
| **OpenRouter** | Deferred / Disabled | Inactive by default (`OPENROUTER_ENABLED=false`). |

*Note: Application-side privacy controls do not guarantee zero retention by third-party cloud or AI providers.*

## 3. Visitor Consent, Audio & Transcripts

- **Explicit Microphone Consent:** AyushLM Live displays a clear Free Tier disclosure before requesting browser microphone access (`getUserMedia`).
- **No Permanent Audio or Transcript Storage:** Raw microphone audio, generated assistant audio, and optional ephemeral live captions are **not** stored in Cloudflare D1, IndexedDB, or `localStorage`.
- **No Automatic Text-History Injection:** Existing text-chat history is never automatically sent into a live voice session.

## 4. Browser-Local Chat Persistence

- Text chat threads are stored locally in your browser's **IndexedDB** (`ayushlm_chat_v1`), isolated by `'guest'` and `'owner'` namespaces, or in memory-only Temporary Chat mode.
- The server does not maintain a persistent transcript database of visitor text conversations.

## 5. Operational Metadata & Authentication

- **Content-Free Telemetry:** D1 `request_logs` and `provider_usage_counters` record latency, status codes, route names, hashed client IP prefixes (for sliding-window rate limiting and shared concurrency leases), and token counts — never prompt text, audio, or responses.
- **Authentication:** Owner Studio uses PBKDF2-HMAC-SHA512 (100,000 iterations) and `HttpOnly` session cookies (`SHA-256` hashed in D1). Developer API keys (`aylm_*`) are hashed at rest with `SHA-256` and verified in constant time (`timingSafeEqual`).

## 6. Data Retention & Limitations

- Visitors can clear local text history anytime via browser storage or the Studio/Chat UI.
- Third-party provider retention is governed by Cloudflare, Groq, and Google policies.
- AyushLM makes no formal regulatory compliance claims (such as GDPR, HIPAA, ISO 27001, or SOC 2 certifications).
