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
import {
  validateThemePostMessage,
  parseValidatedThemeParam,
  normalizeEmbedTheme,
  resolveEmbedPalette,
} from '../src/utils/embed';

async function flush(ms = 25) {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
}

describe('Embedded Chat & Live Voice Mode (/embed)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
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

    // Essential Cyan Glass embedded UI elements present without any navbar header
    expect(container.querySelector('header')).toBeNull();
    expect(container.querySelector('.embed-glass-frame')).toBeTruthy();
    expect(container.querySelector('[data-embed-glass-bg]')).toBeTruthy();
    expect(container.textContent).toContain('AyushLM');
    expect(container.textContent).toContain('Ask AyushLM Anything');
    expect(container.textContent).toContain('Tap to start voice');
    expect(container.querySelector('[data-voice-orb-variant="cyan-glass"]')).toBeTruthy();
    // Idle welcome state hides session-only voice controls and hides New chat until messages exist
    expect(container.querySelector('button[aria-label="New chat"]')).toBeNull();
    expect(container.querySelector('button[aria-label="Mute microphone"]')).toBeNull();
    expect(container.querySelector('button[aria-label="Toggle live captions"]')).toBeNull();
    expect(container.querySelector('button[aria-label="End voice session"]')).toBeNull();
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

    const voiceBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Enable Voice')
    ) as HTMLButtonElement;
    expect(voiceBtn).toBeTruthy();

    await act(async () => {
      voiceBtn.click();
    });
    await flush();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/v1/public/voice/status'),
      expect.objectContaining({ credentials: 'omit' })
    );

    const alertEl = container.querySelector('[role="alert"]');
    expect(alertEl?.textContent).toMatch(/embedded view/i);
    expect(alertEl?.querySelector('a[href*="https://ayushlm.pages.dev"]')).toBeTruthy();
    expect(sessionStorage.getItem('ayushlm_embed_voice_decision')).toBe('declined');

    await act(async () => {
      root.unmount();
    });
  });

  it('prompts once on first /embed arrival and does not repeatedly prompt after Continue with Text', async () => {
    window.history.replaceState({}, '', '/embed');

    const getUserMediaSpy = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: getUserMediaSpy },
    });
    const wsSpy = vi.fn();
    vi.stubGlobal('WebSocket', wsSpy);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<App />);
    });
    await flush();

    // Arrival dialog renders without prematurely requesting mic or opening WebSocket
    expect(container.textContent).toContain('Talk Naturally with AyushLM');
    const enableBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Enable Voice')
    ) as HTMLButtonElement;
    const textBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Continue with Text')
    ) as HTMLButtonElement;
    expect(enableBtn).toBeTruthy();
    expect(textBtn).toBeTruthy();
    expect(getUserMediaSpy).not.toHaveBeenCalled();
    expect(wsSpy).not.toHaveBeenCalled();

    await act(async () => {
      textBtn.click();
    });
    await flush();

    expect(container.textContent).not.toContain('Talk Naturally with AyushLM');
    expect(sessionStorage.getItem('ayushlm_embed_voice_decision')).toBe('declined');
    expect(getUserMediaSpy).not.toHaveBeenCalled();
    expect(wsSpy).not.toHaveBeenCalled();

    await act(async () => {
      root.unmount();
    });

    // Simulate reload: dialog must NOT reappear
    const root2 = createRoot(container);
    await act(async () => {
      root2.render(<App />);
    });
    await flush();

    expect(container.textContent).not.toContain('Talk Naturally with AyushLM');

    await act(async () => {
      root2.unmount();
    });
  });

  it('plays native spoken intro once per session, renders inline VoiceOrb above accessible Composer, coordinates typed/spoken turns, and releases mic/WS on end', async () => {
    window.history.replaceState({}, '', '/embed');

    const trackStopSpy = vi.fn();
    const getUserMediaSpy = vi.fn().mockResolvedValue({
      getAudioTracks: () => [{ enabled: true, stop: trackStopSpy }],
      getTracks: () => [{ stop: trackStopSpy }],
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: getUserMediaSpy },
    });

    const audioStopSpy = vi.fn();
    const AudioCtxMock = vi.fn().mockImplementation(() => ({
      state: 'running',
      sampleRate: 16000,
      currentTime: 0,
      destination: {},
      resume: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
      createMediaStreamSource: () => ({ connect: vi.fn(), disconnect: vi.fn() }),
      createScriptProcessor: () => ({
        connect: vi.fn(),
        disconnect: vi.fn(),
        onaudioprocess: null,
      }),
      createAnalyser: () => ({
        fftSize: 256,
        frequencyBinCount: 128,
        connect: vi.fn(),
        disconnect: vi.fn(),
        getByteTimeDomainData: vi.fn(),
      }),
      createBuffer: () => ({
        duration: 0.5,
        getChannelData: () => new Float32Array(12000),
      }),
      createBufferSource: () => ({
        buffer: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: audioStopSpy,
        onended: null,
      }),
    }));
    (window as any).AudioContext = AudioCtxMock;

    const wsInstances: Array<{
      url: string;
      sent: string[];
      readyState: number;
      onopen?: (ev: any) => void;
      onmessage?: (ev: any) => void;
      onclose?: (ev: any) => void;
      close: ReturnType<typeof vi.fn>;
    }> = [];

    class MockSocket {
      url: string;
      sent: string[] = [];
      readyState = 1;
      onopen?: (ev: any) => void;
      onmessage?: (ev: any) => void;
      onclose?: (ev: any) => void;
      close = vi.fn(() => {
        this.readyState = 3;
      });
      constructor(url: string) {
        this.url = url;
        wsInstances.push(this);
      }
      send(data: string) {
        this.sent.push(data);
      }
    }
    vi.stubGlobal('WebSocket', MockSocket as any);

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/v1/public/voice/status')) {
        return Promise.resolve(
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
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'Typed reply while voice paused cleanly.' } }],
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

    // 1. Visitor clicks Enable Voice
    const enableBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Enable Voice')
    ) as HTMLButtonElement;
    await act(async () => {
      enableBtn.click();
    });
    await flush();

    expect(getUserMediaSpy).toHaveBeenCalledTimes(1);
    expect(wsInstances).toHaveLength(1);
    expect(wsInstances[0].url).toContain('/v1/public/voice/ws');

    // Integrated layout: VoiceOrb, logo, heading, suggestions, and Composer are ALL present together
    expect(container.querySelector('[data-voice-orb-state]')).toBeTruthy();
    expect(container.querySelector('textarea[aria-label="Message"]')).toBeTruthy();
    expect(container.textContent).toContain('Ask AyushLM Anything');
    expect(container.querySelector('button[aria-label="Mute microphone"]')).toBeTruthy();
    expect(container.querySelector('button[aria-label="Toggle live captions"]')).toBeTruthy();
    expect(container.querySelector('button[aria-label="End voice session"]')).toBeTruthy();
    expect(container.textContent).not.toContain('Back to Chat');

    // 2. Simulate session_ready -> sends intro, but does NOT mark played until intro audio actually plays
    await act(async () => {
      wsInstances[0].onopen?.({});
      wsInstances[0].onmessage?.({
        data: JSON.stringify({ type: 'session_ready', model: 'gemini-3.8-live' }),
      });
    });
    await flush();

    expect(wsInstances[0].sent.map((s) => JSON.parse(s))).toContainEqual({ type: 'intro' });
    expect(sessionStorage.getItem('ayushlm_embed_intro_played')).toBeNull();

    // 3. Simulate spoken audio playing -> marks intro played; then visitor sends typed message -> audio playback clears immediately!
    const pcmB64 = btoa(String.fromCharCode(0, 0, 12, 0));
    await act(async () => {
      wsInstances[0].onmessage?.({
        data: JSON.stringify({ type: 'audio', data: pcmB64 }),
      });
    });
    expect(sessionStorage.getItem('ayushlm_embed_intro_played')).toBe('1');
    expect(container.querySelector('[data-voice-orb-state="speaking"]')).toBeTruthy();

    const textarea = container.querySelector('textarea[aria-label="Message"]') as HTMLTextAreaElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
      setter.call(textarea, 'Tell me about his projects');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      const sendBtn = container.querySelector('button[aria-label="Send message"]') as HTMLButtonElement;
      sendBtn.click();
    });
    await flush();

    // Playing voice audio was stopped immediately when typed turn began, and typed reply rendered alongside compact VoiceOrb dock
    expect(audioStopSpy).toHaveBeenCalled();
    expect(container.textContent).toContain('Typed reply while voice paused cleanly.');
    expect(container.querySelector('[data-voice-orb-state]')).toBeTruthy();

    // Delayed audio arriving AFTER typed SSE completed must STILL be suppressed until turn_complete!
    const startCallsBeforeDelayed = AudioCtxMock.mock.results
      .map((r) => r.value)
      .filter(Boolean);
    void startCallsBeforeDelayed;
    await act(async () => {
      wsInstances[0].onmessage?.({
        data: JSON.stringify({ type: 'audio', data: pcmB64 }),
      });
    });
    expect(container.querySelector('[data-voice-orb-state="speaking"]')).toBeNull();

    // Once turn_complete arrives, new voice audio resumes normally
    await act(async () => {
      wsInstances[0].onmessage?.({
        data: JSON.stringify({ type: 'turn_complete' }),
      });
      wsInstances[0].onmessage?.({
        data: JSON.stringify({ type: 'audio', data: pcmB64 }),
      });
    });
    expect(container.querySelector('[data-voice-orb-state="speaking"]')).toBeTruthy();

    // 4. End voice session -> releases mic tracks & closes WebSocket
    const endBtn = container.querySelector('button[aria-label="End voice session"]') as HTMLButtonElement;
    await act(async () => {
      endBtn.click();
    });
    await flush();

    expect(trackStopSpy).toHaveBeenCalled();
    expect(wsInstances[0].close).toHaveBeenCalled();
    expect(container.querySelector('[data-voice-orb-state]')).toBeNull();

    // 5. Re-starting voice in same visitor session does NOT replay intro
    const reopenVoiceBtn = container.querySelector('button[aria-label="Open AyushLM Live voice"]') as HTMLButtonElement;
    await act(async () => {
      reopenVoiceBtn.click();
    });
    await flush();

    await act(async () => {
      wsInstances[1].onopen?.({});
      wsInstances[1].onmessage?.({
        data: JSON.stringify({ type: 'session_ready', model: 'gemini-3.8-live' }),
      });
    });
    await flush();

    expect(wsInstances[1].sent.map((s) => JSON.parse(s))).not.toContainEqual({ type: 'intro' });

    await act(async () => {
      root.unmount();
    });
  });

  it('cancels pending getVoiceStatus and getUserMedia startups on unmount/end without opening WebSocket and releases acquired mic tracks', async () => {
    window.history.replaceState({}, '', '/embed');

    let resolveStatus!: (val: Response) => void;
    const statusPendingPromise = new Promise<Response>((resolve) => {
      resolveStatus = resolve;
    });
    const fetchMock = vi.fn().mockReturnValue(statusPendingPromise);
    vi.stubGlobal('fetch', fetchMock);

    const getUserMediaMock = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: getUserMediaMock },
    });
    const wsCtorSpy = vi.fn();
    vi.stubGlobal('WebSocket', wsCtorSpy);
    (window as any).AudioContext = vi.fn().mockImplementation(() => ({
      state: 'suspended',
      resume: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
      createAnalyser: () => ({
        fftSize: 256,
        frequencyBinCount: 128,
        connect: vi.fn(),
        disconnect: vi.fn(),
        getByteTimeDomainData: vi.fn(),
      }),
    }));

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root1 = createRoot(container);

    await act(async () => {
      root1.render(<App />);
    });
    await flush();

    // Trigger Enable Voice while status probe is pending, then unmount before status resolves
    const enableBtn1 = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Enable Voice')
    ) as HTMLButtonElement;
    await act(async () => {
      enableBtn1.click();
    });
    // Playback AudioContext should be unlocked synchronously during click gesture
    expect((window as any).AudioContext).toHaveBeenCalled();

    await act(async () => {
      root1.unmount();
    });
    await act(async () => {
      resolveStatus(
        new Response(
          JSON.stringify({ enabled: true, provider: 'gemini', model: 'gemini-3.8-live', eligible: true }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
      await flush();
    });
    expect(getUserMediaMock).not.toHaveBeenCalled();
    expect(wsCtorSpy).not.toHaveBeenCalled();

    // Case 2: Cancel while getUserMedia() is pending -> must release acquired tracks and never open WebSocket
    sessionStorage.clear();
    let resolveMic!: (stream: any) => void;
    const micPendingPromise = new Promise((resolve) => {
      resolveMic = resolve;
    });
    getUserMediaMock.mockReturnValue(micPendingPromise);
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ enabled: true, provider: 'gemini', model: 'gemini-3.8-live', eligible: true }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const root2 = createRoot(container);
    await act(async () => {
      root2.render(<App />);
    });
    await flush();

    const enableBtn2 = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Enable Voice')
    ) as HTMLButtonElement;
    await act(async () => {
      enableBtn2.click();
    });
    await flush();

    expect(getUserMediaMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      root2.unmount();
    });

    const acquiredTrackStop = vi.fn();
    await act(async () => {
      resolveMic({
        getAudioTracks: () => [{ enabled: true, stop: acquiredTrackStop }],
        getTracks: () => [{ stop: acquiredTrackStop }],
      });
      await flush();
    });
    expect(acquiredTrackStop).toHaveBeenCalled();
    expect(wsCtorSpy).not.toHaveBeenCalled();
  });

  it('prevents duplicate startup, isolates stale WebSocket callbacks, and retries spoken intro if connection fails before playback', async () => {
    window.history.replaceState({}, '', '/embed');

    let resolveMic!: (stream: any) => void;
    const getUserMediaMock = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveMic = resolve;
        })
    );
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: getUserMediaMock },
    });

    (window as any).AudioContext = vi.fn().mockImplementation(() => ({
      state: 'running',
      sampleRate: 16000,
      currentTime: 0,
      destination: {},
      resume: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
      createMediaStreamSource: () => ({ connect: vi.fn(), disconnect: vi.fn() }),
      createScriptProcessor: () => ({ connect: vi.fn(), disconnect: vi.fn(), onaudioprocess: null }),
      createAnalyser: () => ({
        fftSize: 256,
        frequencyBinCount: 128,
        connect: vi.fn(),
        disconnect: vi.fn(),
        getByteTimeDomainData: vi.fn(),
      }),
      createBuffer: () => ({ duration: 0.5, getChannelData: () => new Float32Array(12000) }),
      createBufferSource: () => ({
        buffer: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null,
      }),
    }));

    const wsInstances: any[] = [];
    class MockSocket {
      sent: string[] = [];
      readyState = 1;
      onopen?: (ev: any) => void;
      onmessage?: (ev: any) => void;
      onerror?: (ev: any) => void;
      onclose?: (ev: any) => void;
      close = vi.fn();
      constructor(public url: string) {
        wsInstances.push(this);
      }
      send(data: string) {
        this.sent.push(data);
      }
    }
    vi.stubGlobal('WebSocket', MockSocket as any);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ enabled: true, provider: 'gemini', model: 'gemini-3.8-live', eligible: true }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<App />);
    });
    await flush();

    // 1. Rapid double startup attempt while getUserMedia is pending -> only 1 getUserMedia & 1 WebSocket
    const enableBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Enable Voice')
    ) as HTMLButtonElement;
    await act(async () => {
      enableBtn.click();
      enableBtn.click();
    });
    await flush();
    expect(getUserMediaMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveMic({
        getAudioTracks: () => [{ enabled: true, stop: vi.fn() }],
        getTracks: () => [{ stop: vi.fn() }],
      });
    });
    await flush();
    expect(wsInstances).toHaveLength(1);

    // 2. ws[0] gets session_ready and sends intro, then fails BEFORE any audio plays -> intro_played stays null
    await act(async () => {
      wsInstances[0].onopen?.({});
      wsInstances[0].onmessage?.({ data: JSON.stringify({ type: 'session_ready', model: 'gemini-3.8-live' }) });
      wsInstances[0].onerror?.({});
    });
    await flush();
    expect(sessionStorage.getItem('ayushlm_embed_intro_played')).toBeNull();

    // 3. Click Retry Voice -> starts ws[1], stale ws[0] close/error must NOT affect ws[1]
    const retryBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Retry Voice')
    ) as HTMLButtonElement;
    expect(retryBtn).toBeTruthy();
    await act(async () => {
      retryBtn.click();
    });
    await flush();
    await act(async () => {
      resolveMic({
        getAudioTracks: () => [{ enabled: true, stop: vi.fn() }],
        getTracks: () => [{ stop: vi.fn() }],
      });
    });
    await flush();
    expect(wsInstances).toHaveLength(2);

    // Stale ws[0] fires late error/close -> must NOT disconnect ws[1]
    await act(async () => {
      wsInstances[0].onerror?.({});
      wsInstances[0].onclose?.({ code: 1006 });
    });
    expect(container.querySelector('[role="alert"]')).toBeNull();

    // ws[1] completes session_ready -> retries intro and marks played only once audio arrives
    await act(async () => {
      wsInstances[1].onopen?.({});
      wsInstances[1].onmessage?.({ data: JSON.stringify({ type: 'session_ready', model: 'gemini-3.8-live' }) });
    });
    await flush();
    expect(wsInstances[1].sent.map((s: string) => JSON.parse(s))).toContainEqual({ type: 'intro' });
    expect(sessionStorage.getItem('ayushlm_embed_intro_played')).toBeNull();

    const pcmB64 = btoa(String.fromCharCode(0, 0, 12, 0));
    await act(async () => {
      wsInstances[1].onmessage?.({ data: JSON.stringify({ type: 'audio', data: pcmB64 }) });
    });
    expect(sessionStorage.getItem('ayushlm_embed_intro_played')).toBe('1');

    await act(async () => {
      root.unmount();
    });
  });

  it('cancels pending voice startup via cleanupSession when clicking Use Text Only (Close voice panel) or Back to Chat', async () => {
    window.history.replaceState({}, '', '/embed');

    let resolveStatus!: (val: Response) => void;
    const fetchMock = vi.fn().mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveStatus = resolve;
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    const getUserMediaMock = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: getUserMediaMock },
    });
    const wsCtorSpy = vi.fn();
    vi.stubGlobal('WebSocket', wsCtorSpy);
    (window as any).AudioContext = vi.fn().mockImplementation(() => ({
      state: 'running',
      resume: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
      createAnalyser: () => ({
        fftSize: 256,
        frequencyBinCount: 128,
        connect: vi.fn(),
        disconnect: vi.fn(),
        getByteTimeDomainData: vi.fn(),
      }),
    }));

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<App />);
    });
    await flush();

    // Start Enable Voice -> status probe is pending and Use Text Only (Close voice panel) is visible
    const enableBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Enable Voice')
    ) as HTMLButtonElement;
    await act(async () => {
      enableBtn.click();
    });
    await flush();

    const closePanelBtn = container.querySelector('button[aria-label="Close voice panel"]') as HTMLButtonElement;
    expect(closePanelBtn).toBeTruthy();
    expect(closePanelBtn.textContent).toContain('Use Text Only');

    await act(async () => {
      closePanelBtn.click();
    });
    await flush();

    // Panel closed; central orb returns to calm idle and resolving pending getVoiceStatus afterward must NOT request mic or open WebSocket
    expect(container.querySelector('[data-voice-orb-state="idle"]')).toBeTruthy();
    expect(container.querySelector('button[aria-label="Close voice panel"]')).toBeNull();
    await act(async () => {
      resolveStatus(
        new Response(
          JSON.stringify({ enabled: true, provider: 'gemini', model: 'gemini-3.8-live', eligible: true }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
      await flush();
    });
    expect(getUserMediaMock).not.toHaveBeenCalled();
    expect(wsCtorSpy).not.toHaveBeenCalled();

    await act(async () => {
      root.unmount();
    });
  });

  it('requires explicit consent when tapping the idle VoiceOrb after declining voice', async () => {
    window.history.replaceState({}, '', '/embed');

    const getUserMediaSpy = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: getUserMediaSpy },
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<App />);
    });
    await flush();

    // Dismiss arrival consent modal
    const textBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Continue with Text')
    ) as HTMLButtonElement;
    await act(async () => {
      textBtn.click();
    });
    await flush();

    // Idle Cyan Glass orb offers manual voice start without bypassing consent modal
    const orbStartBtn = container.querySelector('button[aria-label="Tap to start voice"]') as HTMLButtonElement;
    expect(orbStartBtn).toBeTruthy();
    await act(async () => {
      orbStartBtn.click();
    });
    await flush();

    expect(container.textContent).toContain('Talk Naturally with AyushLM');
    expect(getUserMediaSpy).not.toHaveBeenCalled();

    await act(async () => {
      root.unmount();
    });
  });

  it('supports all seven portfolio theme identifiers, aliases, and live switching without disrupting active voice or chat', async () => {
    expect(normalizeEmbedTheme('dark')).toBe('dark');
    expect(normalizeEmbedTheme('light')).toBe('light');
    expect(normalizeEmbedTheme('neural')).toBe('neural');
    expect(normalizeEmbedTheme('GREEN')).toBe('neural');
    expect(normalizeEmbedTheme('matrix')).toBe('matrix');
    expect(normalizeEmbedTheme('times')).toBe('times');
    expect(normalizeEmbedTheme('newspaper')).toBe('times');
    expect(normalizeEmbedTheme('doom')).toBe('doom');
    expect(normalizeEmbedTheme('batman')).toBe('batman');
    expect(normalizeEmbedTheme('system')).toBe('system');
    expect(normalizeEmbedTheme('javascript:alert(1)')).toBeNull();
    expect(normalizeEmbedTheme('unknown-theme')).toBeNull();

    expect(resolveEmbedPalette('neural', true)).toBe('green');
    expect(resolveEmbedPalette('doom', true)).toBe('green');
    expect(resolveEmbedPalette('matrix', true)).toBe('red');
    expect(resolveEmbedPalette('batman', true)).toBe('red');
    expect(resolveEmbedPalette('times', true)).toBe('times');
    expect(resolveEmbedPalette('system', true)).toBe('dark');
    expect(resolveEmbedPalette('system', false)).toBe('light');

    window.history.replaceState({}, '', '/embed?theme=newspaper');

    const trackStopSpy = vi.fn();
    const getUserMediaSpy = vi.fn().mockResolvedValue({
      getAudioTracks: () => [{ enabled: true, stop: trackStopSpy }],
      getTracks: () => [{ stop: trackStopSpy }],
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: getUserMediaSpy },
    });
    (window as any).AudioContext = vi.fn().mockImplementation(() => ({
      state: 'running',
      sampleRate: 16000,
      currentTime: 0,
      destination: {},
      resume: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
      createMediaStreamSource: () => ({ connect: vi.fn(), disconnect: vi.fn() }),
      createScriptProcessor: () => ({ connect: vi.fn(), disconnect: vi.fn(), onaudioprocess: null }),
      createAnalyser: () => ({
        fftSize: 256,
        frequencyBinCount: 128,
        connect: vi.fn(),
        disconnect: vi.fn(),
        getByteTimeDomainData: vi.fn(),
      }),
      createBuffer: () => ({ duration: 0.5, getChannelData: () => new Float32Array(12000) }),
      createBufferSource: () => ({
        buffer: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null,
      }),
    }));

    const wsInstances: any[] = [];
    class MockSocket {
      sent: string[] = [];
      readyState = 1;
      onopen?: (ev: any) => void;
      onmessage?: (ev: any) => void;
      onclose?: (ev: any) => void;
      close = vi.fn();
      constructor(public url: string) {
        wsInstances.push(this);
      }
      send(data: string) {
        this.sent.push(data);
      }
    }
    vi.stubGlobal('WebSocket', MockSocket as any);

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/v1/public/voice/status')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ enabled: true, provider: 'gemini', model: 'gemini-3.8-live', eligible: true }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({ choices: [{ message: { content: 'Adaptive theme preserved reply.' } }] }),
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

    // Initial `?theme=newspaper` resolves to Times editorial cream palette (light mode)
    expect(document.documentElement.getAttribute('data-embed-palette')).toBe('times');
    expect(container.querySelector('.chat-shell-embed')?.getAttribute('data-embed-palette')).toBe('times');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    // Start Live Voice + complete spoken intro
    const enableBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Enable Voice')
    ) as HTMLButtonElement;
    await act(async () => {
      enableBtn.click();
    });
    await flush();

    await act(async () => {
      wsInstances[0].onopen?.({});
      wsInstances[0].onmessage?.({ data: JSON.stringify({ type: 'session_ready', model: 'gemini-3.8-live' }) });
    });
    await flush();
    const pcmB64 = btoa(String.fromCharCode(0, 0, 12, 0));
    await act(async () => {
      wsInstances[0].onmessage?.({ data: JSON.stringify({ type: 'audio', data: pcmB64 }) });
    });

    // Send a typed message as well so active chat + voice coexist
    const textarea = container.querySelector('textarea[aria-label="Message"]') as HTMLTextAreaElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
      setter.call(textarea, 'Tell me about Ayush');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      (container.querySelector('button[aria-label="Send message"]') as HTMLButtonElement).click();
    });
    await flush();
    expect(container.textContent).toContain('Adaptive theme preserved reply.');

    // Switch live across all portfolio themes via approved postMessage
    const expectations: Array<[string, string, boolean]> = [
      ['neural', 'green', true],
      ['doom', 'green', true],
      ['matrix', 'red', true],
      ['batman', 'red', true],
      ['times', 'times', false],
      ['light', 'light', false],
      ['dark', 'dark', true],
    ];

    for (const [incomingTheme, expectedPalette, expectedDarkClass] of expectations) {
      await act(async () => {
        window.dispatchEvent(
          new MessageEvent('message', {
            origin: 'https://www.ayushcmd.me',
            source: window.parent,
            data: { type: 'ayushlm:theme', theme: incomingTheme },
          })
        );
      });
      expect(document.documentElement.getAttribute('data-embed-palette')).toBe(expectedPalette);
      expect(container.querySelector('[data-embed-glass-bg]')?.getAttribute('data-embed-glass-bg')).toBe(expectedPalette);
      expect(container.querySelector('[data-voice-orb-palette]')?.getAttribute('data-voice-orb-palette')).toBe(expectedPalette);
      expect(document.documentElement.classList.contains('dark')).toBe(expectedDarkClass);
    }

    // Invalid theme values and untrusted origins are ignored
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: 'https://www.ayushcmd.me',
          source: window.parent,
          data: { type: 'ayushlm:theme', theme: 'malicious-css' },
        })
      );
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: 'https://evil.example',
          source: window.parent,
          data: { type: 'ayushlm:theme', theme: 'matrix' },
        })
      );
    });
    expect(document.documentElement.getAttribute('data-embed-palette')).toBe('dark');

    // Existing conversation, single WebSocket, mic permission, and single intro remained intact!
    expect(container.textContent).toContain('Adaptive theme preserved reply.');
    expect(wsInstances).toHaveLength(1);
    expect(wsInstances[0].close).not.toHaveBeenCalled();
    expect(getUserMediaSpy).toHaveBeenCalledTimes(1);
    expect(wsInstances[0].sent.map((s: string) => JSON.parse(s)).filter((m: any) => m.type === 'intro')).toHaveLength(1);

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
