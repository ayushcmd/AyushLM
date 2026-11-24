# 09 — UI/UX Design & Frontend Architecture

## 1. Design Philosophy
- **Clean & Focused:** Minimalist aesthetic inspired by modern conversation interfaces (ChatGPT, Claude), prioritizing legibility, speed, and responsiveness.
- **Accessible & High-Contrast:** Dark and light theme modes with compliant contrast ratios (WCAG AA).
- **Fast First Paint:** Client-side Vite + React bundle with zero heavy UI library overhead; styled cleanly with Tailwind CSS.

---

## 2. Information Architecture

```mermaid
flowchart TD
    App["AyushLM Web Application"]
    App --> ChatView["Personal Chat View (Default)"]
    App --> AdminAuth{"Owner Authenticated?"}
    
    AdminAuth -->|No| LoginModal["Admin Login Screen"]
    AdminAuth -->|Yes| AdminDashboard["Owner Admin Portal"]

    AdminDashboard --> KnowledgeTab["Knowledge Manager (CRUD, Scopes, JSON Import)"]
    AdminDashboard --> KeysTab["API Key Manager (Create, Revoke, Telemetry)"]
    AdminDashboard --> TelemetryTab["Telemetry & Health (Latency, Quotas, Ollama/CloudRun)"]
```

---

## 3. Core UI Views & Features

### 3.1 Chat Interface
- **Sidebar:** Collapsible on mobile; displays chat session history and a "New Chat" action.
- **Message Stream:**
  - Assistant responses rendered via safe Markdown parser with code block syntax highlighting.
  - Action row per assistant response: `Copy Text`, `Regenerate`, and collapsible `Source Facts` pill.
- **Chat Input Bar:** Multi-line expanding textarea with keyboard shortcut (`Enter` to submit, `Shift+Enter` for newline), `Send` button, and `Stop Generating` indicator.

### 3.2 Admin Knowledge Management Dashboard
- **Table / Card View:** Filterable by category (Identity, Education, Projects, Journal, Habits) and visibility (`public` / `private`).
- **Editor Modal:** Form for adding/updating knowledge records with real-time tag input and JSON validation.
- **Retrieval Test Sandbox:** Allows the owner to type a question and preview exactly which records will be matched and ranked by the RAG engine before generation.

### 3.3 API Key Management Dashboard
- **Key Table:** Displays Application Name, Prefix (`ayush_sk_live_...`), Scopes, Rate Limit, Last Used timestamp, and a prominent `Revoke` button.
- **New Key Modal:** Generates key, displays plaintext key once in a secure copyable field with a warning: *"This secret will not be shown again."*
