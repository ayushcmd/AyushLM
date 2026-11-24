# 09 — UI/UX Design, Design System & Frontend Architecture

> **Status:** Approved Design Specification  
> **Aesthetic Philosophy:** 70% Graphite Glass + 30% Minimal  
> **Default Theme:** Dark Graphite  
> **Target Framework:** React + Vite + TypeScript + Tailwind CSS (Phase 4 Implementation)  
> **Last Updated:** 2026-11-24

---

## 1. Design Language & Aesthetic Philosophy

AyushLM employs a **70% Graphite Glass and 30% Minimal** design system:
- **Graphite Glass (70%):** Subtle backdrop blur ($12\text{--}24\text{ px}$), soft translucent border strokes ($1\text{ px}$ solid rgba), deep obsidian glass layers, and quiet monochromatic depth.
- **Minimalist Restraint (30%):** High breathing room, strict typography hierarchies, zero gratuitous colorful gradients, and clean functional interaction states.
- **Icons:** Unified outline icons exclusively from **Lucide React**.
- **Typography:**
  - Primary UI & Prose: **Inter** or **Geist**.
  - Code, Key Identifiers & Math: **JetBrains Mono**.

---

## 2. Color Palettes & Design Tokens

### 2.1 Dark Palette (Recommended Default)
| Token Name | Hex Code | Purpose in UI |
| :--- | :--- | :--- |
| `--bg-base` | `#101010` | Root application background. |
| `--bg-surface` | `#1C1C1E` | Sidebar, cards, popovers, and elevated containers. |
| `--bg-glass` | `#303030` | Translucent glass overlays with `backdrop-blur-md` (30% opacity). |
| `--border-subtle` | `rgba(255, 255, 255, 0.08)` | Dividers, card strokes, and input borders. |
| `--text-primary` | `#F5F5F5` | Headings, user chat messages, active labels. |
| `--text-muted` | `#A1A1AA` | Timestamps, metadata, secondary instructions, placeholder text. |
| `--accent-active` | `#FFFFFF` | Focus rings, active tab indicators, primary submit icons. |

### 2.2 Light Palette
| Token Name | Hex Code | Purpose in UI |
| :--- | :--- | :--- |
| `--bg-base` | `#FFFFFF` | Root canvas background. |
| `--bg-surface` | `#F5F5F5` | Sidebar, container backgrounds. |
| `--bg-glass` | `#E5E5E5` | Frosted container layer with `backdrop-blur-md`. |
| `--border-subtle` | `rgba(0, 0, 0, 0.08)` | Subtle boundary borders. |
| `--text-primary` | `#171717` | High-contrast dark text. |
| `--text-muted` | `#71717A` | Secondary descriptions. |

### 2.3 Spatial Dimensions & Motion Tokens
- **Sidebar Width:** $260\text{--}280\text{ px}$ (collapsible on mobile screens $< 768\text{ px}$).
- **Chat Max Width:** $760\text{--}850\text{ px}$ centered.
- **Chat Composer Radius:** $24\text{ px}$ (pill-curved bottom bar).
- **Card & Modal Radius:** $12\text{--}16\text{ px}$.
- **Backdrop Blur:** $12\text{--}24\text{ px}$.
- **Transition Durations:** $150\text{--}200\text{ ms}$ ease-in-out; respects `prefers-reduced-motion`.

---

## 3. Branding & Animated Splash Screen

Branding assets are located under `asset/`:
```text
asset/
├── public/
│   └── branding/
│       ├── intro.mp4        (183 KB, 3.5s 2D eased deformation morph)
│       ├── intro.webm       (212 KB, WebM fallback)
│       ├── logo.webp        (35 KB, AyushLM mark)
│       └── wordmark.webp    (8 KB, Typography logotype)
├── src/
│   └── components/
│       ├── SplashScreen.tsx (Playback, skip button, safety timeout, session check)
│       └── SplashScreen.css
└── README.md
```

### Splash Screen Behavior
1. **Duration:** 3.5 seconds with immediate `Skip` button and 4-second safety timeout.
2. **Session Storage Invariant:** `sessionStorage.getItem('ayushlm-intro-v1')` prevents replay on in-tab reloads.
3. **Accessibility:** Automatically skipped if the user's OS specifies `prefers-reduced-motion: reduce`.
4. **Zero Startup Lag:** React application mounts in the DOM behind the splash screen during video playback.

---

## 4. Information Architecture & Views

```mermaid
flowchart TD
    Root["AyushLM Client Application"]
    Root --> Splash["SplashScreen Component (3.5s or Skip)"]
    Splash --> MainView["Main Workspace Layout"]

    MainView --> Sidebar["Collapsible Sidebar (260px)"]
    Sidebar --> NewChat["+ New Chat Action"]
    Sidebar --> Search["Search Conversations (IndexedDB)"]
    Sidebar --> HistoryList["Conversation History (Today, Yesterday, Last 7 Days, Pinned)"]
    Sidebar --> AuthFooter["User Role Indicator (Public Visitor / Authenticated Owner)"]

    MainView --> ChatArea["Chat Window (760-850px max-width)"]
    ChatArea --> HeaderBar["Model Tag (ayushlm-v1) + System Status + Theme Toggle"]
    ChatArea --> Welcome["Welcome Card + Suggested Starters (Initial State)"]
    ChatArea --> MessageList["Message Stream + Markdown Syntax + Citations"]
    ChatArea --> Composer["Bottom Pill Input (24px radius, Auto-expand, Send/Stop)"]

    AuthFooter -->|Owner Authenticated| StudioLink["Enter AyushLM Studio"]
    StudioLink --> Studio["AyushLM Studio Dashboard"]

    Studio --> S_Overview["Studio: Overview & Quick Metrics"]
    Studio --> S_Knowledge["Studio: Knowledge Manager (CRUD & Filters)"]
    Studio --> S_Sync["Studio: Datasets & Synchronization Preview"]
    Studio --> S_Keys["Studio: API Keys (Generate, Revoke, Rotate)"]
    Studio --> S_Playground["Studio: RAG Retrieval Test Sandbox"]
    Studio --> S_Analytics["Studio: Telemetry & Traffic Analytics"]
    Studio --> S_Evals["Studio: Benchmark Evaluation Runner"]
    Studio --> S_Status["Studio: System Health & Provider Status"]
    Studio --> S_Settings["Studio: Owner Administration Settings"]
```

---

## 5. Local-Only Conversation Storage Architecture

### 5.1 Storage Segregation Matrix
| Storage Engine | Location | Data Stored | Privacy / Persistence Guarantees |
| :--- | :--- | :--- | :--- |
| **IndexedDB** | Browser Client | Full conversation histories, message arrays, timestamps, pinned state, local session titles. | 100% private to device. Zero chat transcripts stored on server D1 database. |
| **LocalStorage** | Browser Client | UI preferences: selected theme (`dark`, `light`, `system`), sidebar collapsed state. | Non-sensitive presentation state only. |
| **SessionStorage**| Browser Client | Splash screen playback flag (`ayushlm-intro-v1`). | Cleared automatically upon closing the browser tab. |
| **Cloudflare D1** | Server Edge | Verified knowledge records, tags, aliases, API key hashes, non-sensitive telemetry. | Relational operational data; strictly no chat history. |

### 5.2 Client History Controls
- **Export History:** Download all conversation threads as formatted JSON or Markdown.
- **Clear All:** Single-click wipe of client IndexedDB.
- **Temporary Chat:** Toggle "Incognito Mode" to bypass IndexedDB persistence entirely.
- **Privacy Warning:** Documentation informs users that clearing browser site data or browsing in private windows resets local conversation history.
