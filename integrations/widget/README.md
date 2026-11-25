# AyushLM Reference Chat Widget

> **Architecture:** Reusable, zero-dependency, accessible client-side conversational AI widget.  
> **Target:** External websites, portfolio pages, research blogs, and partner applications.  

---

## 1. Security Architecture & Threat Model

1. **Zero Secret Exposure:**
   Client-side JavaScript running in visitors' web browsers must **never** contain secret API keys (`aylm_*` or `gsk_*`). Browser memory, network tabs, and page sources are completely untrusted execution environments.
2. **Server-Side Proxy Pattern:**
   External full-stack applications (Next.js, Express, Remix, Nuxt, Astro, SvelteKit, Django, Flask, FastAPI) implement a lightweight server endpoint (`POST /api/chat`) that:
   - Authenticates and rate-limits the visiting user/session.
   - Attaches `Authorization: Bearer <AYUSHLM_API_KEY>` from server environment variables.
   - Proxies the request to `https://ayushlm-api.ayushcmd08.workers.dev/v1/chat/completions`.
   - Streams the Server-Sent Events (SSE) back to the browser widget.
3. **Static Sites (JAMstack):**
   Static sites deploy a tiny serverless edge function (e.g., Cloudflare Pages Function, Cloudflare Worker, Netlify Function, or Vercel Edge Function) that injects the key server-side.

---

## 2. Drop-in Installation

### Step 1: Copy `ayushlm-widget.js`
Place `ayushlm-widget.js` into your public assets directory (`/public/ayushlm-widget.js`).

### Step 2: Include and Initialize
```html
<script src="/ayushlm-widget.js"></script>
<script>
  AyushLMWidget.init({
    endpoint: '/api/chat', // Your server-side proxy route
    title: 'AyushLM Assistant',
    subtitle: 'Verified personal intelligence about Ayush Raj',
    placeholder: 'Ask about Ayush Raj...',
    suggestedQueries: [
      'What are Ayush Raj\'s core technical skills?',
      'Tell me about Ayush\'s education at IIT Patna',
      'What flagship AI projects has Ayush built?',
      'How can I get in touch with Ayush Raj?'
    ]
  });
</script>
```

---

## 3. Configuration Options

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `endpoint` | `string` | `'/api/chat'` | URL to your backend proxy or public endpoint |
| `title` | `string` | `'AyushLM Assistant'` | Header display title |
| `subtitle` | `string` | `'Personal Language Intelligence'` | Header secondary subtitle |
| `placeholder` | `string` | `'Ask anything about Ayush Raj...'` | Input placeholder text |
| `greeting` | `string` | `'Hello! I am AyushLM...'` | Initial greeting message |
| `suggestedQueries` | `string[]` | `[...]` | Quick starter chips rendered below greeting |
| `theme` | `string` | `'dark'` | Visual theme (`'dark'` supported natively) |

---

## 4. Live Verification
To preview the widget locally:
```powershell
# Open in your default browser
Start-Process integrations/widget/index.html
```
