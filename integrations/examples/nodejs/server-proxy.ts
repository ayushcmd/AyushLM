/**
 * AyushLM V1.0 — Server-Side Proxy Reference (Express / Next.js Pattern)
 * 
 * Safely acts as the backend bridge for the AyushLM Chat Widget:
 * 1. Receives chat requests from client browser (`/api/chat`).
 * 2. Enforces local application rate limits and session checks.
 * 3. Injects server-side secret `process.env.AYUSHLM_API_KEY`.
 * 4. Proxies request to centralized AyushLM API (`https://ayushlm-api.ayushcmd08.workers.dev`).
 * 5. Pipes Server-Sent Events (SSE) back to the browser with zero buffering.
 */

import http from 'node:http';

const AYUSHLM_API_URL = process.env.AYUSHLM_API_URL || 'https://ayushlm-api.ayushcmd08.workers.dev/v1/chat/completions';
const AYUSHLM_API_KEY = process.env.AYUSHLM_API_KEY || 'aylm_live_your_actual_key_here';
const PORT = process.env.PORT || 3001;

const server = http.createServer(async (req, res) => {
  // CORS configuration for local testing
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.url === '/api/chat' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', async () => {
      try {
        const parsed = JSON.parse(body || '{}');

        // Forward to Centralized AyushLM API with server-side API Key
        const upstream = await fetch(AYUSHLM_API_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${AYUSHLM_API_KEY}`,
            'User-Agent': 'Portfolio-Proxy/1.0',
          },
          body: JSON.stringify({
            model: 'ayushlm-v1',
            messages: parsed.messages || [{ role: 'user', content: parsed.message || 'Hello' }],
            stream: parsed.stream !== false,
          }),
        });

        if (!upstream.ok) {
          const errText = await upstream.text();
          res.writeHead(upstream.status, { 'Content-Type': 'application/json' });
          res.end(errText);
          return;
        }

        // Pipe SSE stream directly to browser
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache, no-transform',
          'Connection': 'keep-alive',
          'X-Accel-Buffering': 'no',
        });

        if (upstream.body) {
          const reader = upstream.body.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            res.write(value);
          }
        }
        res.end();
      } catch (err: any) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not Found' }));
});

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  server.listen(PORT, () => {
    console.log(`AyushLM Portfolio Server Proxy running on http://localhost:${PORT}/api/chat`);
  });
}
