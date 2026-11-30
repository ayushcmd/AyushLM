# Third-Party Notices & Dependencies

This document distinguishes open-source software dependencies bundled or used by **AyushLM** from external hosted AI and cloud platform services governed by separate terms of service.

## 1. Open-Source Software Dependencies

### Runtime Dependencies (`apps/gateway` & `apps/web`)
| Package | Version Range | License | Usage |
| :--- | :--- | :--- | :--- |
| `hono` | `^4.6.14` | MIT | Edge API gateway routing and middleware |
| `zod` | `^3.23.8` | MIT | Request, tool, and configuration schema validation |
| `react` / `react-dom` | `^19.0.0` | MIT | Web application and Studio UI |
| `lucide-react` | `^0.468.0` | ISC | UI iconography |
| `idb` | `^8.0.0` | ISC | IndexedDB browser-local chat storage wrapper |

### Development & Build Tooling
| Package | Version Range | License | Usage |
| :--- | :--- | :--- | :--- |
| `typescript` | `^5.6.3` | Apache-2.0 | Static type checking |
| `vite` / `@vitejs/plugin-react` | `^6.0.1` / `^4.3.4` | MIT | Frontend bundler and dev server |
| `tailwindcss` / `postcss` / `autoprefixer` | `^3.4.16` / `^8.4.49` / `^10.4.20` | MIT | Utility CSS styling |
| `vitest` | `^2.1.5` | MIT | Automated gateway and frontend unit testing |
| `wrangler` / `@cloudflare/workers-types` | `^3.91.0` / `^4.20241112.0` | MIT / Apache-2.0 | Cloudflare Workers, Pages, and D1 tooling |
| `tsx` | `^4.19.2` | MIT | TypeScript script execution |
| `jsdom` / `fake-indexeddb` | `^25.0.1` / `^6.2.8` | MIT / Apache-2.0 | Frontend DOM and IndexedDB test emulation |
| `playwright` | `^1.65.1` | Apache-2.0 | Browser visual verification |

*(Exact resolved versions and transitive dependency notices are recorded in `package-lock.json` and each package's `node_modules/*/LICENSE`.)*

## 2. Hosted Services & External Model APIs (Separate Terms)

The following external services are **not** open-source components redistributed by this repository; they are accessed over HTTPS/WSS using the operator's own credentials and are governed by their respective provider terms and privacy policies:

- **Cloudflare Workers, Pages & D1:** Edge compute, static hosting, and serverless SQLite storage (Cloudflare Terms of Service).
- **Groq Cloud (`openai/gpt-oss-20b`, `openai/gpt-oss-120b`):** Primary hosted text inference provider (Groq Terms of Use & model licenses).
- **Google Gemini Developer API (`gemini-3.1-flash-lite`, `gemini-3.8-live`):** Hosted text fallback and real-time native audio Live API (Google APIs Terms of Service & Gemini API Additional Terms). Under the Gemini Free Tier, submitted audio and context may be used by Google to improve its products.
