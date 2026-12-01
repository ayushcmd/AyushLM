interface PagesEnv {
  AYUSHLM_API?: {
    fetch: (input: Request | string, init?: RequestInit) => Promise<Response>;
  };
  GATEWAY_ORIGIN?: string;
}

const ALLOWED_PROXY_PREFIXES = ['/health', '/auth/', '/v1/'];

export function isIsolatedPublicEmbedPath(pathname: string): boolean {
  return (
    pathname === '/v1/public/chat/completions' ||
    pathname === '/v1/public/voice/status' ||
    pathname === '/v1/public/voice/ws'
  );
}

export function resolveUpstreamGatewayPath(requestUrl: string): { allowed: boolean; targetUrl: URL | null } {
  const url = new URL(requestUrl);
  const stripped = url.pathname.replace(/^\/api/, '') || '/';
  const allowed = ALLOWED_PROXY_PREFIXES.some((prefix) =>
    prefix.endsWith('/') ? stripped.startsWith(prefix) : stripped === prefix
  );
  if (!allowed) {
    return { allowed: false, targetUrl: null };
  }
  const targetUrl = new URL(url.href);
  targetUrl.pathname = stripped;
  return { allowed: true, targetUrl };
}

export async function onRequest(context: { request: Request; env: PagesEnv }): Promise<Response> {
  const { request, env } = context;
  const resolved = resolveUpstreamGatewayPath(request.url);

  if (!resolved.allowed || !resolved.targetUrl) {
    return new Response(
      JSON.stringify({
        error: {
          message: 'API route not permitted by Pages proxy allowlist.',
          code: 'proxy_route_not_allowed',
        },
      }),
      {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }

  const incomingUrl = new URL(request.url);
  const targetUrl = resolved.targetUrl;

  const headers = new Headers(request.headers);
  headers.set('X-Forwarded-Host', incomingUrl.host);
  headers.set('X-Forwarded-Proto', incomingUrl.protocol.replace(':', ''));

  // Never forward owner session cookies or bearer credentials on isolated public-only paths
  if (isIsolatedPublicEmbedPath(targetUrl.pathname)) {
    headers.delete('cookie');
    headers.delete('authorization');
  }

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const proxyInit: RequestInit & { duplex?: 'half' } = {
    method: request.method,
    headers,
    body: hasBody ? request.body : undefined,
    redirect: 'manual',
    ...(hasBody ? { duplex: 'half' as const } : {}),
  };

  let upstreamRes: Response;
  if (env.AYUSHLM_API) {
    const boundRequest = new Request(targetUrl.toString(), proxyInit);
    upstreamRes = await env.AYUSHLM_API.fetch(boundRequest);
  } else if (env.GATEWAY_ORIGIN) {
    const fallbackUrl = new URL(targetUrl.pathname + targetUrl.search, env.GATEWAY_ORIGIN);
    upstreamRes = await fetch(fallbackUrl.toString(), proxyInit);
  } else {
    return new Response(
      JSON.stringify({
        error: {
          message: 'Backend Service Binding (AYUSHLM_API) is not configured on Cloudflare Pages.',
          code: 'service_binding_missing',
        },
      }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }

  // Preserve Cloudflare Workers WebSocket upgrade responses directly
  if (upstreamRes.status === 101 || request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
    return upstreamRes;
  }

  const responseHeaders = new Headers(upstreamRes.headers);
  responseHeaders.set('X-Content-Type-Options', 'nosniff');
  if (targetUrl.pathname.startsWith('/auth/') || responseHeaders.get('Content-Type')?.includes('text/event-stream')) {
    responseHeaders.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  }

  return new Response(upstreamRes.body, {
    status: upstreamRes.status,
    statusText: upstreamRes.statusText,
    headers: responseHeaders,
  });
}
