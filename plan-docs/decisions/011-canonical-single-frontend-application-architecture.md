# ADR-011: Canonical Single Frontend Application Architecture in `apps/web`

> **Status:** Accepted  
> **Date:** 2026-11-24  
> **Deciders:** Ayush Raj (`ayushcmd`), Coding Agent  
> **Technical Scope:** Frontend Architecture, Monorepo Layout & Application Routing

---

## 1. Context & Problem Statement
During initial architectural documentation, `apps/web` was designated in the repository root workspaces as the web application container. In subsequent completion handoff discussions, a separate name `apps/studio` was informally proposed.

Maintaining two disparate frontend applications (e.g., `apps/web` for public visitor chat and `apps/studio` for owner administration) would introduce significant liability:
1. **Code Duplication:** Both portals require the exact same Monochromatic Graphite Glass design tokens, Lucide icon system, SplashScreen integration, API client, theme provider, and authentication session checks.
2. **Operational Overhead:** Two separate build configurations, Vite development servers, port allocations, and deployment bundles would increase maintenance complexity and break the scale-to-zero / zero-operating-cost mandate.
3. **User Experience:** An administrative owner logged in to AyushLM should be able to seamlessly switch between the ChatGPT-style conversation interface and the Studio administrative overview without cross-origin redirects or re-authentication.

---

## 2. Decision
We establish **`apps/web` as the Single, Canonical React 19 Frontend Application**:

1. **Unified Workspace:** All frontend code, components, routes, and branding assets reside in `apps/web`.
2. **Unified Routing:** The application handles both public and administrative routes:
   - **Public Routes:** `/` (New Chat), `/chat/:id` (Local Conversation), `/login` (Owner Login), `/settings` (User Preferences).
   - **Protected Studio Routes:** `/studio` (Overview), `/studio/knowledge` (Knowledge Management), `/studio/datasets` (Sync & Import), `/studio/api-keys` (API Key Lifecycle), `/studio/playground` (Developer Playground), `/studio/analytics` (Telemetry), `/studio/evaluations` (Evaluation Benchmarks), `/studio/system` (Health & Models), `/studio/settings` (Admin Settings).
3. **Client-Side Route Protection:** Studio routes are guarded by client-side authentication checks; unauthenticated attempts redirect to `/login`. (The gateway backend continues to strictly enforce cryptographic authentication and scope checks for all administrative API calls).
4. **Branding Consolidation:** The verified branding assets from `asset/` (`intro.mp4`, `intro.webm`, `logo.webp`, `wordmark.webp`, `SplashScreen.tsx`, `SplashScreen.css`) are integrated directly into `apps/web/public/branding/` and `apps/web/src/components/`.

---

## 3. Consequences

### Positive
- **Single Build Artifact:** One Vite build yields the entire client application, deployable to Cloudflare Pages or static storage with zero cost.
- **Shared Design System:** 100% reuse of Graphite Glass CSS tokens, component primitives, and responsive layout shells.
- **Fluid Navigation:** Instant client-side transitions between public chat and Studio management without page reloads.

### Negative / Trade-offs
- **Bundle Size Management:** Studio administration views must be modularly structured or code-split to prevent administrative code from inflating the initial visitor chat bundle.
