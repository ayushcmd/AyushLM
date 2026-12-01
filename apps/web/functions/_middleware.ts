interface MiddlewareEnv {
  EMBED_EXTRA_FRAME_ANCESTORS?: string;
}

export const APPROVED_FRAME_ANCESTORS = [
  'https://www.ayushcmd.me',
  'https://ayushcmd.me',
] as const;

export function isEmbedDocumentPath(pathname: string): boolean {
  return pathname === '/embed' || pathname === '/embed/';
}

export function resolveAllowedFrameAncestors(extraOrigins?: string): string[] {
  const ancestors: string[] = [...APPROVED_FRAME_ANCESTORS];
  if (!extraOrigins) return ancestors;

  for (const raw of extraOrigins.split(',')) {
    const candidate = raw.trim();
    if (!candidate || candidate.includes('*')) continue;
    try {
      const parsed = new URL(candidate);
      const isHttps = parsed.protocol === 'https:';
      const isLoopbackHttp =
        parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
      if ((isHttps || isLoopbackHttp) && parsed.origin === candidate && !ancestors.includes(parsed.origin)) {
        ancestors.push(parsed.origin);
      }
    } catch {
      // Ignore malformed origins
    }
  }

  return ancestors;
}

export function applySecurityHeaders(
  requestUrl: string,
  response: Response,
  extraEmbedOrigins?: string
): Response {
  const url = new URL(requestUrl);
  if (response.status === 101 || url.pathname.startsWith('/api/')) {
    return response;
  }

  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');

  if (isEmbedDocumentPath(url.pathname)) {
    const ancestors = resolveAllowedFrameAncestors(extraEmbedOrigins);
    headers.delete('X-Frame-Options');
    headers.set('Content-Security-Policy', `frame-ancestors ${ancestors.join(' ')}`);
    headers.set('Permissions-Policy', 'microphone=(self)');
  } else {
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Content-Security-Policy', "frame-ancestors 'none'");
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function onRequest(context: {
  request: Request;
  env?: MiddlewareEnv;
  next: () => Promise<Response>;
}): Promise<Response> {
  const response = await context.next();
  return applySecurityHeaders(context.request.url, response, context.env?.EMBED_EXTRA_FRAME_ANCESTORS);
}
