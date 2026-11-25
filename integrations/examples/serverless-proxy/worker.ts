/**
 * AyushLM V1.0 — Secure Serverless Edge Proxy Pattern (Cloudflare Worker)
 * 
 * Target: Static portfolio websites hosted on Cloudflare Pages, Netlify, or Vercel.
 * Provides a secure backend bridge (`/api/chat`) that injects `env.AYUSHLM_API_KEY` server-side,
 * completely preventing API key leakage into client-side browser bundles.
 * 
 * CREDENTIAL POLICY:
 * - API keys must never be exposed to browser clients.
 * - Key resides in Cloudflare Worker encrypted secrets (`npx wrangler secret put AYUSHLM_API_KEY`).
 */

export interface Env {
  AYUSHLM_API_KEY: string;
  AYUSHLM_GATEWAY_URL?: string;
  ALLOWED_ORIGIN?: string; // Optional: restrict to specific portfolio domain (e.g. 'https://ayushraj.dev')
}

const MAX_PAYLOAD_BYTES = 64 * 1024; // 64 KB maximum payload

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = env.ALLOWED_ORIGIN || '*';

    // Handle preflight CORS
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        },
      });
    }

    const url = new URL(request.url);
    if (url.pathname !== '/api/chat' || request.method !== 'POST') {
      return new Response(JSON.stringify({ error: { message: 'Not Found', code: 'route_not_found' } }), {
        status: 404,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin }
      });
    }

    // 1. Secret Verification: Ensure API key is bound to the Worker environment
    if (!env.AYUSHLM_API_KEY) {
      return new Response(JSON.stringify({
        error: {
          message: 'Serverless proxy misconfigured: AYUSHLM_API_KEY secret is not bound.',
          type: 'configuration_error',
          code: 'missing_api_key'
        }
      }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin }
      });
    }

    // 2. Origin Verification (if configured)
    const requestOrigin = request.headers.get('Origin');
    if (env.ALLOWED_ORIGIN && env.ALLOWED_ORIGIN !== '*' && requestOrigin && requestOrigin !== env.ALLOWED_ORIGIN) {
      return new Response(JSON.stringify({
        error: {
          message: 'Cross-origin request blocked by serverless proxy policy.',
          type: 'security_error',
          code: 'forbidden_origin'
        }
      }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    try {
      // 3. Request Validation
      const contentLength = Number(request.headers.get('content-length')) || 0;
      if (contentLength > MAX_PAYLOAD_BYTES) {
        return new Response(JSON.stringify({
          error: {
            message: 'Payload too large. Maximum request size is 64 KB.',
            type: 'invalid_request_error',
            code: 'payload_too_large'
          }
        }), {
          status: 413,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin }
        });
      }

      const body = await request.json().catch(() => ({}));
      
      let messages = body.messages;
      if (!Array.isArray(messages) || messages.length === 0) {
        const single = typeof body.message === 'string' ? body.message.trim() : '';
        if (!single) {
          return new Response(JSON.stringify({
            error: {
              message: 'Invalid request: "messages" array or "message" string is required.',
              type: 'invalid_request_error',
              code: 'invalid_payload'
            }
          }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin }
          });
        }
        messages = [{ role: 'user', content: single.slice(0, 2000) }];
      } else {
        messages = messages
          .filter((m: any) => m && typeof m.content === 'string' && m.content.trim())
          .slice(-10)
          .map((m: any) => ({
            role: m.role === 'assistant' ? 'assistant' : 'user',
            content: String(m.content).trim().slice(0, 2000)
          }));
      }

      const gatewayUrl = env.AYUSHLM_GATEWAY_URL || 'https://ayushlm-api.ayushcmd08.workers.dev/v1/chat/completions';

      // 4. Forward to Centralized AyushLM API with server-side API Key
      const upstream = await fetch(gatewayUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${env.AYUSHLM_API_KEY}`,
          'User-Agent': 'AyushLM-Serverless-Proxy/1.0',
        },
        body: JSON.stringify({
          model: 'ayushlm-v1',
          messages,
          stream: body.stream !== false,
        }),
      });

      const responseHeaders = new Headers(upstream.headers);
      responseHeaders.set('Access-Control-Allow-Origin', origin);

      return new Response(upstream.body, {
        status: upstream.status,
        headers: responseHeaders,
      });
    } catch (err: any) {
      return new Response(JSON.stringify({ error: { message: err.message || 'Serverless proxy error' } }), {
        status: 500,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': origin,
        },
      });
    }
  },
};
