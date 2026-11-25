/**
 * AyushLM V1.0 — Serverless Edge Proxy Pattern (Cloudflare Worker)
 * 
 * Target: Static portfolio websites hosted on Cloudflare Pages, Netlify, or Vercel.
 * Provides a secure backend bridge (`/api/chat`) that injects `env.AYUSHLM_API_KEY` server-side,
 * completely preventing API key leakage into client-side browser bundles.
 */

export interface Env {
  AYUSHLM_API_KEY: string;
  AYUSHLM_GATEWAY_URL?: string;
  ALLOWED_ORIGIN?: string;
}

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
      return new Response(JSON.stringify({ error: 'Not Found' }), { status: 404 });
    }

    try {
      const body = await request.json();
      const gatewayUrl = env.AYUSHLM_GATEWAY_URL || 'https://ayushlm-api.ayushcmd08.workers.dev/v1/chat/completions';

      const upstream = await fetch(gatewayUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${env.AYUSHLM_API_KEY}`,
          'User-Agent': 'AyushLM-Serverless-Proxy/1.0',
        },
        body: JSON.stringify({
          model: 'ayushlm-v1',
          messages: body.messages || [{ role: 'user', content: body.message || 'Hello' }],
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
      return new Response(JSON.stringify({ error: err.message }), {
        status: 500,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': origin,
        },
      });
    }
  },
};
