/** @vitest-environment jsdom */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import App from '../src/App';
import { AyushLMApiClient } from '../src/api/client';
import * as db from '../src/storage/db';
import { onRequest as pagesProxyOnRequest } from '../functions/api/[[path]]';
import {
  applySecurityHeaders,
  resolveAllowedFrameAncestors,
} from '../functions/_middleware';
import { validateThemePostMessage, parseValidatedThemeParam } from '../src/utils/embed';

async function flush(ms = 25) {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
}

describe('Embedded Chat & Live Voice Mode (/embed)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    document.documentElement.classList.add('dark');
    window.history.replaceState({}, '', '/');

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('prefers-color-scheme: dark'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    global.ResizeObserver = class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    } as any;

    Element.prototype.scrollIntoView = vi.fn();

    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue({
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      beginPath: vi.fn(),
      arc: vi.fn(),
      ellipse: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      clip: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    window.history.replaceState({}, '', '/');
  });

  it('enforces framing headers on /embed vs strict frame denial on standalone, /login, and /studio', () => {
    const embedRes = applySecurityHeaders(
      'https://ayushlm.pages.dev/embed?theme=dark',
      new Response('<html></html>', { status: 200, headers: { 'X-Frame-Options': 'DENY' } })
    );
    expect(embedRes.headers.get('Content-Security-Policy')).toBe(
      'frame-ancestors https://www.ayushcmd.me https://ayushcmd.me'
    );
    expect(embedRes.headers.get('X-Frame-Options')).toBeNull();
    expect(embedRes.headers.get('Permissions-Policy')).toBe('microphone=(self)');
    expect(embedRes.headers.get('X-Content-Type-Options')).toBe('nosniff');

    const embedSlashRes = applySecurityHeaders(
      'https://ayushlm.pages.dev/embed/',
      new Response('<html></html>', { status: 200 })
    );
    expect(embedSlashRes.headers.get('Content-Security-Policy')).toBe(
      'frame-ancestors https://www.ayushcmd.me https://ayushcmd.me'
    );

    for (const protectedUrl of [
      'https://ayushlm.pages.dev/',
      'https://ayushlm.pages.dev/login',
      'https://ayushlm.pages.dev/studio',
      'https://ayushlm.pages.dev/studio/knowledge',
      'https://ayushlm.pages.dev/embed/studio',
    ]) {
      const protectedRes = applySecurityHeaders(protectedUrl, new Response('<html></html>', { status: 200 }));
      expect(protectedRes.headers.get('Content-Security-Policy')).toBe("frame-ancestors 'none'");
      expect(protectedRes.headers.get('X-Frame-Options')).toBe('DENY');
    }

    // Wildcards and insecure/non-local HTTP domains are never admitted
    expect(resolveAllowedFrameAncestors()).toEqual([
      'https://www.ayushcmd.me',
      'https://ayushcmd.me',
    ]);
    const ancestors = resolveAllowedFrameAncestors('*, https://*.vercel.app, http://evil.example, not-a-url');
    expect(ancestors).toEqual(['https://www.ayushcmd.me', 'https://ayushcmd.me']);
    const scopedPreview = resolveAllowedFrameAncestors('https://portfolio-preview-123.vercel.app');
    expect(scopedPreview).toEqual([
      'https://www.ayushcmd.me',
      'https://ayushcmd.me',
      'https://portfolio-preview-123.vercel.app',
    ]);
  });

  it('strips owner session cookies and bearer tokens on Pages proxy isolated public embed routes', async () => {
    let forwardedHeaders: Headers | null = null;
    const mockBinding = {
      async fetch(req: Request | string) {
        const request = typeof req === 'string' ? new Request(req) : req;
        forwardedHeaders = request.headers;
        return new Response('{"ok":true}', { status: 200, headers: { 'Content-Type': 'application/json' } });
      },
    };

    await pagesProxyOnRequest({
      request: new Request('https://ayushlm.pages.dev/api/v1/public/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: 'ayushlm_session=owner_secret_cookie',
          Authorization: 'Bearer ayush_sess_secret_bearer',
        },
        body: JSON.stringify({ model: 'ayushlm-v1', messages: [{ role: 'user', content: 'Hi' }] }),
      }),
      env: { AYUSHLM_API: mockBinding },
    });

    expect(forwardedHeaders?.get('cookie')).toBeNull();
    expect(forwardedHeaders?.get('authorization')).toBeNull();

    // Standalone /api/v1/chat/completions keeps owner credentials intact
    await pagesProxyOnRequest({
      request: new Request('https://ayushlm.pages.dev/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: 'ayushlm_session=owner_secret_cookie',
        },
        body: JSON.stringify({ model: 'ayushlm-v1', messages: [{ role: 'user', content: 'Hi' }] }),
      }),
      env: { AYUSHLM_API: mockBinding },
    });

    expect(forwardedHeaders?.get('cookie')).toBe('ayushlm_session=owner_secret_cookie');
  });

  it('renders /embed without sidebar, login, studio, owner mode, or version/model badges and prevents privileged API calls', async () => {
    window.history.replaceState({}, '', '/embed');

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ authenticated: true, user: { name: 'Ayush Raj' } }), { status: 200 })
    );
    vi.stubGlobal('fetch', fetchMock);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<App />);
    });
    await flush();

    // Should NEVER call /auth/session in embedded mode
    expect(fetchMock).not.toHaveBeenCalled();

    // Essential embedded UI elements present
    expect(container.textContent).toContain('AyushLM');
    expect(container.textContent).toContain('Ask AyushLM Anything');
    expect(container.querySelector('button[aria-label="New chat"]')).toBeTruthy();
    expect(container.querySelector('button[aria-label="Appearance settings"]')).toBeTruthy();
    const openFullLink = container.querySelector('a[aria-label="Open Full AyushLM"]') as HTMLAnchorElement;
    expect(openFullLink).toBeTruthy();
    expect(openFullLink.target).toBe('_blank');
    expect(openFullLink.rel).toContain('noopener');
    expect(openFullLink.href).toContain('https://ayushlm.pages.dev');

    // Privileged controls strictly absent
    expect(container.querySelector('aside')).toBeNull();
    expect(container.querySelector('button[aria-label="Open sidebar"]')).toBeNull();
    expect(container.textContent).not.toContain('Owner Login');
    expect(container.textContent).not.toContain('AyushLM Studio');
    expect(container.textContent).not.toContain('Owner Mode');
    expect(container.textContent).not.toContain('Owner Scope Active');
    expect(container.textContent).not.toContain('v2.0.0');
    expect(container.textContent).not.toContain('GPT-OSS');

    // Appearance settings modal omits owner/storage/version/model fields
    const settingsBtn = container.querySelector('button[aria-label="Appearance settings"]') as HTMLButtonElement;
    await act(async () => {
      settingsBtn.click();
    });
    await flush();

    expect(container.textContent).toContain('Appearance Settings');
    expect(container.textContent).toContain('Animated Background');
    expect(container.textContent).not.toContain('Export JSON');
    expect(container.textContent).not.toContain('Persistent Storage');
    expect(container.textContent).not.toContain('v2.0.0');
    expect(container.textContent).not.toContain('GPT-OSS');

    // Client publicOnly guard throws on privileged calls
    const publicClient = new AyushLMApiClient('http://localhost:8787', { publicOnly: true });
    await expect(publicClient.login('secret')).rejects.toThrow(/disabled/i);
    await expect(publicClient.getInferenceStatus()).rejects.toThrow(/disabled/i);

    await act(async () => {
      root.unmount();
    });
  });

  it('isolates embedded conversation state from standalone owner/guest IndexedDB history and aborts active requests on unmount', async () => {
    await db.saveConversation({
      id: 'owner-secret-conv',
      title: 'Private Owner Thread Title',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      namespace: 'owner',
      isPinned: false,
      model: 'ayushlm-v1',
    });

    window.history.replaceState({}, '', '/embed');

    let capturedUrl = '';
    let capturedCredentials: RequestCredentials | undefined;
    let capturedSignal: AbortSignal | undefined;

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      capturedUrl = url;
      capturedCredentials = init?.credentials;
      capturedSignal = init?.signal ?? undefined;
      return Promise.resolve(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'Ayush Raj studies CSDA at IIT Patna.' } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<App />);
    });
    await flush();

    expect(container.textContent).not.toContain('Private Owner Thread Title');

    const textarea = container.querySelector('textarea[aria-label="Message"]') as HTMLTextAreaElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
      setter.call(textarea, 'Where does Ayush study?');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      const sendBtn = container.querySelector('button[aria-label="Send message"]') as HTMLButtonElement;
      sendBtn.click();
    });
    await flush();

    expect(capturedUrl).toContain('/v1/public/chat/completions');
    expect(capturedUrl).not.toMatch(/^.*\/v1\/chat\/completions$/);
    expect(capturedCredentials).toBe('omit');
    expect(container.textContent).toContain('Ayush Raj studies CSDA at IIT Patna.');

    // Verify zero embedded messages leaked into IndexedDB
    const guestConvs = await db.getConversations('guest');
    expect(guestConvs.length).toBe(0);

    // Clicking New Chat clears embedded messages back to welcome screen
    const newChatBtn = container.querySelector('button[aria-label="New chat"]') as HTMLButtonElement;
    await act(async () => {
      newChatBtn.click();
    });
    await flush();
    expect(container.textContent).toContain('Ask AyushLM Anything');

    // Unmounting aborts in-flight stream
    fetchMock.mockImplementationOnce((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise(() => {}); // pending stream
    });
    const promptBtn = Array.from(container.querySelectorAll('button.suggestion'))[0] as HTMLButtonElement;
    await act(async () => {
      promptBtn.click();
    });
    expect(capturedSignal?.aborted).toBe(false);

    await act(async () => {
      root.unmount();
    });
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('blocks nested navigation attempts to /studio or /login from inside /embed', async () => {
    window.history.replaceState({}, '', '/embed');

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<App />);
    });
    await flush();

    await act(async () => {
      window.history.pushState({}, '', '/studio');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await flush();

    expect(container.textContent).not.toContain('AyushLM Studio');
    expect(container.textContent).toContain('Ask AyushLM Anything');

    await act(async () => {
      root.unmount();
    });
  });

  it('validates ?theme= query params and postMessage theme synchronization strictly', async () => {
    expect(parseValidatedThemeParam('?theme=light')).toBe('light');
    expect(parseValidatedThemeParam('?theme=dark')).toBe('dark');
    expect(parseValidatedThemeParam('?theme=system')).toBe('system');
    expect(parseValidatedThemeParam('?theme=invalid')).toBeNull();

    window.history.replaceState({}, '', '/embed?theme=light');

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<App />);
    });
    await flush();

    expect(document.documentElement.classList.contains('dark')).toBe(false);

    // Reject untrusted origin
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: 'https://evil.example',
          source: window.parent,
          data: { type: 'ayushlm:theme', theme: 'dark' },
        })
      );
    });
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    // Reject wrong source even with approved origin
    expect(
      validateThemePostMessage(
        { origin: 'https://www.ayushcmd.me', source: {} as Window, data: { type: 'ayushlm:theme', theme: 'dark' } },
        window.parent
      )
    ).toBeNull();

    // Accept valid approved origin + source + payload
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: 'https://www.ayushcmd.me',
          source: window.parent,
          data: { type: 'ayushlm:theme', theme: 'dark' },
        })
      );
    });
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    await act(async () => {
      root.unmount();
    });
  });

  it('uses public voice endpoints in /embed and provides Open Full AyushLM fallback on iframe mic block', async () => {
    window.history.replaceState({}, '', '/embed');

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          enabled: true,
          provider: 'gemini',
          model: 'gemini-3.8-live',
          eligible: true,
          eligibility_reason: 'validated_configuration',
          public_knowledge_allowed: true,
          knowledge_only: true,
          max_session_seconds: 300,
          idle_timeout_seconds: 30,
          max_concurrent_per_visitor: 1,
          disclosure: 'AyushLM Live uses Google Gemini Free Tier.',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError')),
      },
    });
    (window as any).AudioContext = vi.fn();

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<App />);
    });
    await flush();

    const voiceBtn = container.querySelector('button[aria-label="Open AyushLM Live voice"]') as HTMLButtonElement;
    await act(async () => {
      voiceBtn.click();
    });
    await flush();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/v1/public/voice/status'),
      expect.objectContaining({ credentials: 'omit' })
    );

    const startBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Start Voice Session')
    ) as HTMLButtonElement;
    await act(async () => {
      startBtn.click();
    });
    await flush();

    const alertEl = container.querySelector('[role="alert"]');
    expect(alertEl?.textContent).toMatch(/embedded view/i);
    expect(alertEl?.querySelector('a[href*="https://ayushlm.pages.dev"]')).toBeTruthy();

    await act(async () => {
      root.unmount();
    });
  });

  it('preserves standalone application with sidebar and login intact on /', async () => {
    window.history.replaceState({}, '', '/');

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ authenticated: false, user: null, scopes: ['public:read'] }), { status: 200 })
    );
    vi.stubGlobal('fetch', fetchMock);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<App />);
    });
    await flush();

    expect(container.querySelector('aside')).toBeTruthy();
    expect(container.textContent).toContain('Owner Login');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/auth/session'),
      expect.objectContaining({ credentials: 'include' })
    );

    await act(async () => {
      root.unmount();
    });
  });
});
