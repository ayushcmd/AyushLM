# 09 — UI/UX Design, Design System & Frontend Architecture

> **Status:** Approved Design Specification  
> **Aesthetic Philosophy:** 70% Graphite Glass + 30% Minimal  
> **Default Theme:** Dark Graphite  
> **Target Framework:** React + Vite + TypeScript + Tailwind CSS (Phase 4 Implementation)  
> **Last Updated:** 2026-11-24

---

## V1.5 material update

The shared tokens in `apps/web/src/index.css` supersede the historical palette below. Blue Glass uses #090D11 graphite, #F1F5F9 text and #B6D2EB accents. Pearl Glass uses #EEF3F6, #182B3A and #365F80 respectively. Translucent fills and directional inset highlights mark panel boundaries. Shell panels use 14px backdrop blur, cards use static gradients, and menus use denser fills for legibility. Unsupported blur falls back to a solid surface.

Desktop suggestions scroll independently above the composer. Mobile layouts use a drawer, a single suggestion column and a dynamic viewport. Reduced-motion preferences suppress transitions and the focus ring adapts to each theme.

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

---

## 6. Implementation Verification & Visual Proof Gallery

All frontend views and components are implemented in [`apps/web`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/apps/web) and visually verified through the automated Playwright Chromium test runner ([`scripts/capture_screenshots.mjs`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/scripts/capture_screenshots.mjs)). High-resolution screenshots are captured in [`plan-docs/screenshots/`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/):

| View | Screenshot File | Viewport | Verified Capabilities |
| :--- | :--- | :--- | :--- |
| **Splash Screen** | [`01_splash_screen.png`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/01_splash_screen.png) | 1440×900 | Branded intro video/fallback, progress indicator, session flag. |
| **Empty Chat** | [`02_chat_empty.png`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/02_chat_empty.png) | 1440×900 | 4 category starter cards, glass composer pill, model badge. |
| **Active Stream** | [`03_chat_active_stream.png`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/03_chat_active_stream.png) | 1440×900 | SSE token decoding, animated cursor, responsive Stop button. |
| **Citations & Message** | [`04_chat_citations.png`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/04_chat_citations.png) | 1440×900 | Verifiable source pills, code copy button, regenerate action. |
| **Mobile Navigation** | [`05_mobile_drawer.png`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/05_mobile_drawer.png) | 375×812 | Collapsible sliding drawer, touch targets, mobile responsiveness. |
| **Owner Authentication** | [`06_login_modal.png`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/06_login_modal.png) | 1440×900 | Single-owner login modal, secure password input, error handling. |
| **Studio Overview** | [`07_studio_overview.png`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/07_studio_overview.png) | 1440×900 | Quick metric summary, health checks, rapid action shortcuts. |
| **Studio Knowledge** | [`08_studio_knowledge.png`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/08_studio_knowledge.png) | 1440×900 | Knowledge table, search, category filter, scope badges. |
| **Knowledge Modal** | [`09_studio_knowledge_modal.png`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/09_studio_knowledge_modal.png) | 1440×900 | Default-private creation guardrail, public scope warning callout. |
| **Studio Datasets** | [`10_studio_datasets.png`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/10_studio_datasets.png) | 1440×900 | 4 source datasets, SHA-256 hash sync status, Markdown preview. |
| **Studio API Keys** | [`11_studio_api_keys.png`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/11_studio_api_keys.png) | 1440×900 | Key listing, prefix display, rate limit tiers, revoke/rotate actions. |
| **API Key Creation** | [`12_studio_key_modal.png`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/12_studio_key_modal.png) | 1440×900 | One-time secret disclosure banner, copy button, scope assignment. |
| **Studio Playground** | [`13_studio_playground.png`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/13_studio_playground.png) | 1440×900 | Grounding tester, temperature/top_p sliders, cURL/JS/Py snippets. |
| **Studio Analytics** | [`14_studio_analytics.png`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/14_studio_analytics.png) | 1440×900 | Telemetry graphs, request logs, token usage, status code breakdown. |
| **Studio System** | [`15_studio_system.png`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/15_studio_system.png) | 1440×900 | Inference engine status (`ayushlm-v1`), D1 health, memory metrics. |
| **Phase 5B Studio Inference** | [`phase5b-studio-inference-control.png`](file:///c:/Projects/1.GITHUB-ayushcmd/AyushLM/plan-docs/screenshots/phase5b-studio-inference-control.png) | 1280×800 | Multi-provider routing strategy, masked Groq status, opt-in privacy toggle, daily budget telemetry. |

- **Phase 5B UI Updates:** Updated chat landing copy (`"Ask AyushLM Anything"`) and composer (`"Ask AyushLM anything..."`) cleanly (strictly text-only without dead voice/camera buttons), added explicit SSE `interrupted_stream` **Retry** button controls (`MessageItem.tsx`, `client.ts`), and added responsive mobile Studio tabs + flex-safe sidebar (`StudioLayout.tsx`, `StudioSystem.tsx`).

## V1.5 ambient stardust — 2026-11-27

Native Canvas 2D adds 200 desktop, 100 tablet and 60 mobile particles to the existing empty chat screen. Approximately 78% use a soft logo-centred distribution. Diameters range from 0.8 to 2.5 CSS pixels and opacity from 0.20 to 0.50. Dark colors are #365779, #6093C4, #93BDE9, #B6D2EB and #D6E7F8. Light mode uses #365779, #426A90, #507DA5 and #6093C4.

Mouse influence is 120px and touch influence 75px. Spring stiffness is 0.012 per normalized frame, velocity damping is 0.86, and repulsion strength is 0.65 for mouse and 0.45 for touch. The frame delta is capped at 32ms and backing resolution at 1.5 device pixels per CSS pixel.

Animated Background defaults to enabled and persists through the existing theme context with localStorage. Reduced motion omits the drawing and stops the loop. Hidden tabs pause it. Empty-state unmount removes the loop, observers and pointer/visibility/media listeners. Pointer observation is passive and the canvas ignores hit testing.

