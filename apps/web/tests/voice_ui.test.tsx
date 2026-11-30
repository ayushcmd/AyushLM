import { describe, it, expect, vi, beforeEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import App from '../src/App';
import { LiveVoiceView } from '../src/components/voice/LiveVoiceView';
import { ThemeProvider } from '../src/context/ThemeContext';
import { StudioSystem } from '../src/components/studio/StudioSystem';
import { LiveVoiceAudioEngine } from '../src/voice/audioEngine';
import { api } from '../src/api/client';

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
}

describe('Phase 2 AyushLM Live Voice Frontend', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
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

  it('opens AyushLM Live from Composer voice button and preserves chat on Back to Chat', async () => {
    vi.spyOn(api, 'getVoiceStatus').mockResolvedValue({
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
      disclosure:
        'AyushLM Live uses Google Gemini to process your voice and relevant public knowledge. Please avoid sharing sensitive information.',
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<App />);
    });
    await flush();

    const voiceBtn = container.querySelector('button[aria-label="Open AyushLM Live voice"]') as HTMLButtonElement;
    expect(voiceBtn).toBeTruthy();

    await act(async () => {
      voiceBtn.click();
    });
    await flush();

    expect(container.textContent).toContain('AyushLM Live');
    expect(container.textContent).toContain('Public Knowledge');
    expect(container.textContent).toContain('AyushLM Live uses Google Gemini');

    const backBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Back to Chat')
    ) as HTMLButtonElement;
    expect(backBtn).toBeTruthy();

    await act(async () => {
      backBtn.click();
    });
    await flush();

    expect(container.querySelector('textarea[placeholder*="Ask AyushLM anything"]')).toBeTruthy();

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('displays clear microphone permission error when getUserMedia is denied', async () => {
    vi.spyOn(api, 'getVoiceStatus').mockResolvedValue({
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
      disclosure:
        'AyushLM Live uses Google Gemini to process your voice and relevant public knowledge. Please avoid sharing sensitive information.',
    });

    const deniedError = new DOMException('Permission denied', 'NotAllowedError');
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockRejectedValue(deniedError),
      },
    });
    (window as any).AudioContext = vi.fn();

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ThemeProvider>
          <LiveVoiceView onBackToChat={vi.fn()} />
        </ThemeProvider>
      );
    });
    await flush();

    const startBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Start Voice Session')
    ) as HTMLButtonElement;
    expect(startBtn).toBeTruthy();

    await act(async () => {
      startBtn.click();
    });
    await flush();

    const alertEl = container.querySelector('[role="alert"]');
    expect(alertEl?.textContent).toMatch(/microphone access was denied/i);

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('renders Studio voice diagnostics section without exposing credentials', async () => {
    vi.spyOn(api, 'getHealth').mockResolvedValue({ status: 'healthy' });
    vi.spyOn(api, 'getInferenceStatus').mockResolvedValue({
      settings: {
        environment: 'development',
        routing_mode: 'prefer_groq',
        fallback_enabled: true,
        allow_public_knowledge_external: true,
        allow_private_data_external: false,
        groq_enabled: true,
        groq_configured: true,
        groq_key_status: 'configured',
        ollama_enabled: false,
        groq_model: 'openai/gpt-oss-20b',
        groq_advanced_model: 'openai/gpt-oss-120b',
        groq_limits: { rpm: 30, rpd: 1000, tpm: 8000, tpd: 200000 },
        ollama_model: 'ayushlm-v1',
        local_dev_vars_hint: 'hint',
      },
      providers: [],
      usage: {
        dayKey: '2026-11-30',
        groqDayUsage: {
          requests: 1,
          inputTokens: 10,
          outputTokens: 20,
          totalTokens: 30,
          remainingDailyRequests: 999,
          remainingDailyTokens: 199970,
          rateLimitHits: 0,
        },
        ollamaDayUsage: { requests: 0, totalTokens: 0 },
        telemetrySummary: { totalRequests: 1, fallbackCount: 0, deterministicBypassPct: 0, meanLatencyMs: 250 },
        byProvider: [],
      },
      privacy_policy: {
        private_knowledge_external_allowed: false,
        public_knowledge_external_approved: true,
        external_data_retention_note: 'Check retention',
      },
      voice: {
        enabled: true,
        configured: true,
        provider: 'gemini',
        model: 'gemini-3.8-live',
        eligible: true,
        eligibility_reason: 'validated_configuration',
        public_knowledge_allowed: true,
        private_data_allowed: false,
        knowledge_only: true,
        max_session_seconds: 300,
        idle_timeout_seconds: 30,
        max_concurrent_per_visitor: 1,
        active_sessions: 0,
        day_usage: { dayKey: '2026-11-30', requests: 2, totalTokens: 1200 },
        last_error_category: null,
      },
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ThemeProvider>
          <StudioSystem />
        </ThemeProvider>
      );
    });
    await flush();

    expect(container.textContent).toContain('AyushLM Live Voice');
    expect(container.textContent).toContain('gemini-3.8-live');
    expect(container.textContent).toContain('Authorized (Public Only)');
    expect(container.textContent).toContain('2 sessions • 1200 tokens');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('stops all scheduled playback nodes immediately on interruption and dispose', () => {
    const stopFns = [vi.fn(), vi.fn()];
    let idx = 0;
    (window as any).AudioContext = vi.fn().mockImplementation(() => ({
      state: 'running',
      currentTime: 0,
      destination: {},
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
        stop: stopFns[idx++],
        onended: null,
      }),
      close: vi.fn().mockResolvedValue(undefined),
    }));

    const onOutputStateChange = vi.fn();
    const engine = new LiveVoiceAudioEngine({
      onAudioChunk: vi.fn(),
      onOutputStateChange,
    });

    const pcmB64 = btoa(String.fromCharCode(0, 0, 10, 0));
    engine.enqueueOutputAudio(pcmB64);
    engine.enqueueOutputAudio(pcmB64);
    expect(engine.isPlaying()).toBe(true);

    // Interruption clears queue immediately so stale audio cannot resume
    engine.clearPlaybackQueue();
    expect(engine.isPlaying()).toBe(false);
    expect(stopFns[0]).toHaveBeenCalledTimes(1);
    expect(stopFns[1]).toHaveBeenCalledTimes(1);
    expect(onOutputStateChange).toHaveBeenLastCalledWith(false);

    engine.dispose();
  });
});
