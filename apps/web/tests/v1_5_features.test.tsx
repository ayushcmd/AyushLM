import { describe, it, expect, vi, beforeEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider, useTheme } from '../src/context/ThemeContext';
import { EmptyChatState } from '../src/components/chat/EmptyChatState';
import App from '../src/App';

beforeEach(() => {
  localStorage.clear();

  // Mock ResizeObserver
  global.ResizeObserver = class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  } as any;

  // Mock Canvas 2D context
  HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue({
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
  }) as any;

  // Mock layout bounds for JSDOM
  window.HTMLElement.prototype.getBoundingClientRect = vi.fn().mockReturnValue({
    left: 0,
    top: 0,
    width: 300,
    height: 300,
    right: 300,
    bottom: 300,
  });

  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
});

describe('AyushLM V1.5 Core Features & Regressions', () => {
  it('instant startup: renders application directly without splash screen, video elements or intro overlay', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(App));
    });

    // Verify zero intro splash artifacts
    expect(container.querySelector('.ayush-splash')).toBeNull();
    expect(container.querySelector('video')).toBeNull();
    expect(container.textContent).not.toContain('Skip intro');

    // Verify main chat interface mounted directly
    expect(container.querySelector('.welcome-logo')).not.toBeNull();
    expect(container.textContent).toContain('Ask AyushLM Anything');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('ambient particles: mounts canvas inside EmptyChatState when animatedBackground is enabled', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(
          ThemeProvider,
          null,
          React.createElement(EmptyChatState, { onSelectPrompt: vi.fn() })
        )
      );
    });

    // Canvas element should be present with proper styling and attribute
    const canvas = container.querySelector('canvas');
    expect(canvas).not.toBeNull();
    expect(canvas?.hasAttribute('data-ambient-particles')).toBe(true);
    expect(canvas?.style.position).toBe('absolute');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('particles preference: respects disabled state and localStorage persistence', async () => {
    localStorage.setItem('ayushlm_animated_background', 'false');

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(
          ThemeProvider,
          null,
          React.createElement(EmptyChatState, { onSelectPrompt: vi.fn() })
        )
      );
    });

    // Canvas should NOT be mounted when animated background is toggled off
    expect(container.querySelector('canvas')).toBeNull();

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('theme switching: toggles between dark (Blue Glass) and light (Pearl Glass)', async () => {
    let themeControls: any;
    const TestConsumer: React.FC = () => {
      themeControls = useTheme();
      return React.createElement('div', { id: 'theme-state' }, themeControls.effectiveTheme);
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(
          ThemeProvider,
          null,
          React.createElement(TestConsumer)
        )
      );
    });

    expect(themeControls.effectiveTheme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // Switch to light
    await act(async () => {
      themeControls.setTheme('light');
    });

    expect(themeControls.effectiveTheme).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('ayushlm_theme')).toBe('light');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
