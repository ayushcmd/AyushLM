# AyushLM — Secure Embedded Chat & Live Voice Integration Guide

> **Embedded Application URL:** `https://ayushlm.pages.dev/embed`  
> **Standalone Full App URL:** `https://ayushlm.pages.dev`  
> **Approved Framing Origins:** `https://www.ayushcmd.me`, `https://ayushcmd.me`  
> **Scope:** Public knowledge only (`visibility = 'public'`) + general conversation  

---

## 1. Overview

AyushLM provides an isolated, iframe-compatible `/embed` route styled with **Adaptive Glass** themes synchronized with the owner portfolio, reusing the production Server-Sent Events (SSE) streaming engine and native **AyushLM Live** real-time voice experience (`gemini-3.8-live`) over the same-origin Cloudflare Pages API proxy (`/api/v1/public/*`).

Unlike the standalone application (`/`), `/embed` permanently removes the conversation sidebar, history search, Owner Login, Owner Mode indicators, Studio navigation, and version/model badges, wraps the entire workspace inside an outer curved glass frame without a secondary top navbar, retains a discreet contextual **New Chat** button once messages exist, and tucks **Appearance Settings** and **Open Full AyushLM** beside the composer's **Public Scope** indicator.

---

## 2. Recommended Iframe Markup

```html
<iframe
  src="https://ayushlm.pages.dev/embed"
  title="AyushLM AI"
  allow="microphone"
  loading="lazy"
  referrerpolicy="strict-origin-when-cross-origin"
></iframe>
```

### Supported Theme Parameters (7 Portfolio Themes / 5 Shared Palettes)

| Portfolio Theme | Accepted Query / `postMessage` Values | Shared Visual Palette | Appearance |
| :--- | :--- | :--- | :--- |
| Dark (Default) | `dark` | Cyan Glass (`dark`) | Muted cyan accent (`#78b8c0`) on obsidian (`#050d10`) |
| Light | `light` | Pearl Cyan Glass (`light`) | Soft cyan accent (`#2c747e`) on pearl white (`#eaf2f3`) |
| Neural | `neural`, `green` | Emerald Glass (`green`) | Emerald green accent (`#2cd47e`) on black (`#020805`) |
| DOOM | `doom` | Emerald Glass (`green`) | Shared green-on-black glass palette |
| Matrix | `matrix` | Crimson Glass (`red`) | Crimson red accent (`#e03e4c`) on black (`#060304`) |
| BATMAN | `batman` | Crimson Glass (`red`) | Shared crimson-on-black glass palette |
| Times | `times`, `newspaper` | Editorial Paper (`times`) | Editorial charcoal accent (`#26231f`) on warm cream (`#f4efe4`) |
| System | `system` | Cyan Glass (`dark` or `light`) | Follows visitor OS `prefers-color-scheme` |

Unrecognized or malformed `theme` query values are safely ignored (never injected into CSS or DOM state).

---

## 3. Framing Security & Parent-Page Policies

### Approved Framing Origins

Cloudflare Pages middleware (`apps/web/functions/_middleware.ts`) sets document-level response headers:

- **`/embed` and `/embed/`**:
  - `Content-Security-Policy: frame-ancestors https://www.ayushcmd.me https://ayushcmd.me`
  - `X-Frame-Options` is omitted on `/embed` so approved parent origins can embed cleanly.
  - `Permissions-Policy: microphone=(self)`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
- **Standalone `/`, `/login`, `/studio/*`, `/chat/*`, and any unexpected subpath (e.g. `/embed/studio`)**:
  - `Content-Security-Policy: frame-ancestors 'none'`
  - `X-Frame-Options: DENY`

Wildcard framing (`*`, `https://*.vercel.app`) is strictly rejected. Even if client-side navigation inside `/embed` attempts to open `/login` or `/studio`, the router locks the embedded session to `/embed`.

### Required Parent-Page Security Headers (`ayushcmd.me`)

If the host portfolio sets its own Content Security Policy or Permissions Policy:

1. **CSP `frame-src`:** Allow `https://ayushlm.pages.dev`:
   ```text
   frame-src 'self' https://ayushlm.pages.dev;
   ```
2. **Permissions-Policy (for Live Voice):** Do **not** set `microphone=()` on the parent page. Delegate microphone permission explicitly to `https://ayushlm.pages.dev` (or `self` + origin):
   ```text
   Permissions-Policy: microphone=(self "https://ayushlm.pages.dev")
   ```
3. **Iframe `sandbox` attribute:** Avoid `sandbox` unless strictly needed; if used, never omit `allow-scripts` or `allow-same-origin` (which would break same-origin `/api` connectivity and Web Audio).

### Temporary Development / Preview Origin Testing

Production commits never allow wildcard `*.vercel.app` origins. For temporary local or single-preview testing:

- **Local verification:** Use `scripts/verify_embed_mode.mjs` (serves a cross-origin parent harness on `http://127.0.0.1:4190` framing `http://127.0.0.1:4191/embed`).
- **Temporary preview testing on Cloudflare Pages:** Set a temporary, exact HTTPS origin in the Cloudflare Pages preview environment variable `EMBED_EXTRA_FRAME_ANCESTORS` (e.g., `https://portfolio-git-feature-ayushcmd.vercel.app`) and remove it once testing concludes. Wildcards (`*`) and non-loopback `http://` origins are rejected automatically.

---

## 4. Mandatory Public-Only Security & Conversation Isolation

Embedded mode is enforced at the **trusted server boundary**, never by hiding UI controls alone:

1. **Dedicated Public-Only Request Paths:**
   - Text chat: `POST /api/v1/public/chat/completions` (`credentials: 'omit'`)
   - Voice status: `GET /api/v1/public/voice/status` (`credentials: 'omit'`)
   - Voice WebSocket: `GET /api/v1/public/voice/ws`
2. **Pages Proxy Credential Stripping (`apps/web/functions/api/[[path]].ts`):**
   - Strips `Cookie` and `Authorization` headers before forwarding `/v1/public/chat/completions` and `/v1/public/voice/*` to the gateway.
3. **Gateway Middleware Enforcement (`apps/gateway/src/middleware/auth.ts`):**
   - Forces `authContext` to `{ type: 'public', scopes: ['public:read'], rateLimitRpm: 20 }` on `/v1/public/chat/completions`, `/v1/public/voice/status`, and `/v1/public/voice/ws`, ignoring any `ayushlm_session` cookie, `ayush_sess_*` bearer token, or client body/header flags.
   - Preserves the `20 RPM` public visitor rate limit and enforces `visibility = 'public'` at the D1 SQL layer.
4. **Conversation & Storage Isolation:**
   - Embedded mode does not read or write standalone IndexedDB (`ayushlm_chat_v1`) namespaces (`guest` or `owner`), does not depend on third-party cookies, and operates cleanly in-memory even when iframe storage is restricted by browser privacy settings.
   - No permanent server-side conversation transcripts or voice recordings are stored.
   - Unmounting or closing the embedded page aborts in-flight SSE requests (`AbortController`) and closes active WebSockets and microphone `MediaStream` tracks (`pagehide` + component cleanup).

---

## 5. Theme Synchronization Contract (`postMessage`)

The parent page on an approved origin (`https://www.ayushcmd.me` or `https://ayushcmd.me`) can update the embedded theme dynamically without reloading the iframe, resetting active conversations, interrupting SSE streaming, or disconnecting Live Voice:

```ts
type EmbedThemeId =
  | 'dark'
  | 'light'
  | 'neural'
  | 'green'      // portfolio internal alias for Neural
  | 'matrix'
  | 'times'
  | 'newspaper'  // portfolio internal alias for Times
  | 'doom'
  | 'batman'
  | 'system';

const iframe = document.getElementById('ayushlm-embed') as HTMLIFrameElement | null;
iframe?.contentWindow?.postMessage(
  { type: 'ayushlm:theme', theme: 'neural' satisfies EmbedThemeId },
  'https://ayushlm.pages.dev'
);
```

Validation enforced by `/embed`:
- `event.origin` must exactly match `https://www.ayushcmd.me` or `https://ayushcmd.me`.
- `event.source` must strictly equal `window.parent`.
- `event.data` must be a plain object `{ type: 'ayushlm:theme', theme }` where `theme` matches one of the validated identifiers or portfolio aliases above (`dark`, `light`, `neural`, `green`, `matrix`, `times`, `newspaper`, `doom`, `batman`, `system`).
- Unknown strings, arbitrary CSS, scripts, and credentials/transcripts over `postMessage` are strictly rejected. Never use `'*'` as the `postMessage` `targetOrigin`.

---

## 6. Live Voice Inside Iframe & Browser Limitations

1. **Permission Delegation:** Requires `allow="microphone"` on the `<iframe>` and HTTPS (`window.isSecureContext === true`) on both parent and embedded origins.
2. **Arrival Consent & Native Spoken Introduction:** On first visit to `/embed`, a Blue Glass consent dialog prompts the visitor with **Enable Voice** or **Continue with Text**. Microphone capture and the Gemini Live WebSocket open only after clicking **Enable Voice**. Once connected (`session_ready`), the Gateway triggers AyushLM's native Gemini Live spoken introduction once per visitor session (`sessionStorage` prevents automatic replay on reload, and declining voice avoids repeated prompts).
3. **Unified Inline Workspace:** In `/embed`, `VoiceOrb` renders directly inside the center chat workspace above the text composer (transitioning to a compact dock above the composer once messages appear) with **Mute**, **Captions**, and **End Voice** controls. Submitting typed text interrupts active voice playback cleanly so typed and spoken responses never overlap.
4. **Same-Origin WebSocket:** Audio streams over `wss://ayushlm.pages.dev/api/v1/public/voice/ws`, preserving existing concurrency leases (`global=1`, `visitor=1`), `45,000` TPM / `90,000` TPD Free Tier safeguards, `30s` RMS inactivity timeout, and `300s` max duration.
5. **Browser Limitations & Fallback:**
   - Some browsers or strict mobile webviews restrict microphone capture inside third-party iframes or block clipboard/storage APIs.
   - If `getUserMedia` is denied or unsupported inside the iframe, **AyushLM Live** displays a clear explanation alongside an **Open Full AyushLM** link (`https://ayushlm.pages.dev`, `target="_blank" rel="noopener noreferrer"`), and falls back cleanly to text chat.
   - Visitors can also switch to full-tab mode anytime from the **Open Full AyushLM** button in the embedded header.

---

## 7. Responsive Container & Next.js / React Integration Example

Give the iframe container explicit height (and `min-h-0` inside flex parents) so scrolling and mobile keyboards behave smoothly without page-level double scrollbars:

```tsx
'use client';

import { useEffect, useRef } from 'react';

interface AyushLMEmbedProps {
  theme?:
    | 'dark'
    | 'light'
    | 'neural'
    | 'green'
    | 'matrix'
    | 'times'
    | 'newspaper'
    | 'doom'
    | 'batman'
    | 'system';
}

const AYUSHLM_ORIGIN = 'https://ayushlm.pages.dev';

export function AyushLMEmbed({ theme = 'dark' }: AyushLMEmbedProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'ayushlm:theme', theme },
      AYUSHLM_ORIGIN
    );
  }, [theme]);

  return (
    <div className="w-full h-[min(760px,calc(100dvh-6rem))] min-h-[460px] rounded-2xl overflow-hidden border border-white/10">
      <iframe
        ref={iframeRef}
        src={`${AYUSHLM_ORIGIN}/embed?theme=${encodeURIComponent(theme)}`}
        title="AyushLM AI"
        allow="microphone"
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        className="w-full h-full border-0 block"
      />
    </div>
  );
}
```

> **Note:** Existing Developer API integrations (`POST /v1/chat/completions`, canonical `ayushlm-v1`, `integrations/widget/ayushlm-widget.js`) remain fully functional and unchanged; see [docs/developers/README.md](README.md) for server-side proxy API key usage.
