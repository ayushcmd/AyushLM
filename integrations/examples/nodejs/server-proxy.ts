/**
 * AyushLM V1.0 — Secure Server-Side Proxy Reference (Express / Next.js / Node.js)
 * 
 * Safely acts as the backend bridge for the AyushLM Chat Widget:
 * 1. Receives chat requests from client browser (`/api/chat`).
 * 2. Enforces local application rate limits and payload validation (Abuse Protection).
 * 3. Injects server-side secret `process.env.AYUSHLM_API_KEY`.
 * 4. Proxies request to centralized AyushLM API (`https://ayushlm-api.ayushcmd08.workers.dev`).
 * 5. Pipes Server-Sent Events (SSE) back to the browser with zero buffering.
 * 
 * CREDENTIAL POLICY:
 * - Permanent API keys are stored exclusively in server environment secrets (`AYUSHLM_API_KEY`).
 * - Client browsers NEVER receive or transmit the API key.
 */

import http from 'node:http';

const AYUSHLM_API_URL = process.env.AYUSHLM_API_URL || 'https://ayushlm-api.ayushcmd08.workers.dev/v1/chat/completions';
const AYUSHLM_API_KEY = process.env.AYUSHLM_API_KEY || '';
const PORT = Number(process.env.PORT) || 3001;
const MAX_PAYLOAD_BYTES = 64 * 1024; // 64 KB maximum payload limit

// In-Memory Sliding-Window Rate Limiter for Public Abuse Protection
const ipRequestTimestamps = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQUESTS_PER_WINDOW = 30; // 30 requests per minute per IP

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = ipRequestTimestamps.get(ip) || [];
  const validTimestamps = timestamps.filter(t => now - t < RATE_LIMIT_WINDOW_MS);
  
  if (validTimestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    ipRequestTimestamps.set(ip, validTimestamps);
    return true;
  }

  validTimestamps.push(now);
  ipRequestTimestamps.set(ip, validTimestamps);
  return false;
}

const server = http.createServer(async (req, res) => {
  // CORS configuration for portfolio frontend
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.url === '/api/chat' && req.method === 'POST') {
    const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';

    // 1. Abuse Protection: Rate Limiting
    if (isRateLimited(clientIp)) {
      res.writeHead(429, { 
        'Content-Type': 'application/json',
        'Retry-After': '60'
      });
      res.end(JSON.stringify({ 
        error: {
          message: 'Too many requests. Please wait a moment before sending another message.',
          type: 'rate_limit_error',
          code: 'rate_limit_exceeded'
        }
      }));
      return;
    }

    // 2. Secret Verification: Ensure API key is configured server-side
    if (!AYUSHLM_API_KEY || AYUSHLM_API_KEY === 'aylm_live_your_actual_key_here') {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ 
        error: {
          message: 'Server proxy misconfigured: AYUSHLM_API_KEY environment variable is not set.',
          type: 'configuration_error',
          code: 'missing_api_key'
        }
      }));
      return;
    }

    let body = '';
    let bytesReceived = 0;

    req.on('data', chunk => {
      bytesReceived += chunk.length;
      if (bytesReceived > MAX_PAYLOAD_BYTES) {
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ 
          error: {
            message: 'Payload too large. Maximum request size is 64 KB.',
            type: 'invalid_request_error',
            code: 'payload_too_large'
          }
        }));
        req.destroy();
        return;
      }
      body += chunk;
    });

    req.on('end', async () => {
      if (res.writableEnded) return;

      try {
        const parsed = JSON.parse(body || '{}');

        // 3. Request Validation: Format messages
        let messages = parsed.messages;
        if (!Array.isArray(messages) || messages.length === 0) {
          const single = typeof parsed.message === 'string' ? parsed.message.trim() : '';
          if (!single) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ 
              error: {
                message: 'Invalid request: "messages" array or "message" string is required.',
                type: 'invalid_request_error',
                code: 'invalid_payload'
              }
            }));
            return;
          }
          messages = [{ role: 'user', content: single.slice(0, 2000) }];
        } else {
          // Sanitize messages array
          messages = messages
            .filter((m: any) => m && typeof m.content === 'string' && m.content.trim())
            .slice(-10) // Keep recent dialogue window
            .map((m: any) => ({
              role: m.role === 'assistant' ? 'assistant' : 'user',
              content: String(m.content).trim().slice(0, 2000)
            }));
        }

        // 4. Forward to Centralized AyushLM API with server-side API Key
        const upstream = await fetch(AYUSHLM_API_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${AYUSHLM_API_KEY}`,
            'User-Agent': 'AyushLM-Portfolio-Proxy/1.0',
          },
          body: JSON.stringify({
            model: 'ayushlm-v1',
            messages,
            stream: parsed.stream !== false,
          }),
        });

        if (!upstream.ok) {
          const errText = await upstream.text();
          res.writeHead(upstream.status, { 'Content-Type': 'application/json' });
          res.end(errText);
          return;
        }

        // 5. Pipe SSE stream or JSON response directly to browser
        const contentType = upstream.headers.get('content-type') || 'application/json';
        res.writeHead(upstream.status, {
          'Content-Type': contentType,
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
        if (!res.writableEnded) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { message: err.message || 'Internal proxy error' } }));
        }
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: { message: 'Not Found', code: 'route_not_found' } }));
});

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  server.listen(PORT, () => {
    console.log(`AyushLM Portfolio Server Proxy running on http://localhost:${PORT}/api/chat`);
  });
}

export { server, isRateLimited };
