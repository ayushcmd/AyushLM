/**
 * AyushLM V1.0 — Reusable Reference Chat Widget
 * 
 * Embeddable, zero-dependency, accessible conversational AI widget.
 * Designed for external websites (e.g., Ayush Raj's portfolio, research blogs, and project sites).
 * 
 * SECURITY ARCHITECTURE:
 * - Communicates with an application backend proxy (e.g. `/api/chat`) or public endpoint.
 * - NEVER accepts or requires permanent secret API keys in client-side browser JavaScript.
 * - Supports real-time Server-Sent Events (SSE) streaming with AbortController cancellation.
 * 
 * Usage:
 *   <script src="ayushlm-widget.js"></script>
 *   <script>
 *     AyushLMWidget.init({
 *       endpoint: '/api/chat',
 *       title: 'AyushLM Assistant',
 *       placeholder: 'Ask about Ayush Raj...',
 *       theme: 'dark'
 *     });
 *   </script>
 */

(function (window, document) {
  'use strict';

  const DEFAULT_OPTIONS = {
    endpoint: '/api/chat',
    title: 'AyushLM Assistant',
    subtitle: 'Personal Language Intelligence about Ayush Raj',
    placeholder: 'Ask anything about Ayush Raj...',
    theme: 'dark', // 'dark' | 'light'
    greeting: 'Hello! I am AyushLM, an AI assistant with verified knowledge about Ayush Raj. How can I help you today?',
    suggestedQueries: [
      'What are Ayush Raj\'s core technical skills?',
      'Tell me about Ayush\'s education at IIT Patna',
      'What flagship AI projects has Ayush built?',
      'How can I get in touch with Ayush Raj?'
    ]
  };

  class AyushLMWidgetController {
    constructor(userOptions = {}) {
      this.options = { ...DEFAULT_OPTIONS, ...userOptions };
      this.isOpen = false;
      this.isGenerating = false;
      this.messages = [];
      this.abortController = null;
      this.dom = {};

      this._injectStyles();
      this._buildDOM();
      this._bindEvents();

      if (this.options.greeting) {
        this.addMessage('assistant', this.options.greeting);
      }
    }

    _injectStyles() {
      if (document.getElementById('ayushlm-widget-styles')) return;

      const css = `
        :root {
          --aylm-bg: #121212;
          --aylm-surface: #1e1e1e;
          --aylm-border: rgba(255, 255, 255, 0.1);
          --aylm-text: #f5f5f5;
          --aylm-muted: #888888;
          --aylm-primary: #ffffff;
          --aylm-user-bubble: #2a2a2a;
          --aylm-assistant-bubble: #181818;
          --aylm-accent: #10b981;
        }

        .ayushlm-widget-container {
          position: fixed;
          bottom: 24px;
          right: 24px;
          z-index: 999999;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          color: var(--aylm-text);
        }

        .ayushlm-launcher-btn {
          width: 56px;
          height: 56px;
          border-radius: 28px;
          background: #1a1a1a;
          border: 1px solid var(--aylm-border);
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform 0.2s ease, box-shadow 0.2s ease;
          outline: none;
        }

        .ayushlm-launcher-btn:hover {
          transform: scale(1.05);
          box-shadow: 0 12px 28px rgba(0, 0, 0, 0.6);
        }

        .ayushlm-launcher-btn svg {
          width: 24px;
          height: 24px;
          fill: none;
          stroke: #ffffff;
          stroke-width: 2;
          stroke-linecap: round;
          stroke-linejoin: round;
        }

        .ayushlm-chat-panel {
          position: fixed;
          bottom: 96px;
          right: 24px;
          width: 380px;
          height: 560px;
          max-width: calc(100vw - 48px);
          max-height: calc(100vh - 120px);
          background: var(--aylm-bg);
          border: 1px solid var(--aylm-border);
          border-radius: 16px;
          box-shadow: 0 20px 48px rgba(0, 0, 0, 0.6);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          opacity: 0;
          transform: translateY(16px) scale(0.96);
          pointer-events: none;
          transition: opacity 0.25s cubic-bezier(0.16, 1, 0.3, 1), transform 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .ayushlm-chat-panel.open {
          opacity: 1;
          transform: translateY(0) scale(1);
          pointer-events: auto;
        }

        .ayushlm-header {
          padding: 16px;
          background: var(--aylm-surface);
          border-bottom: 1px solid var(--aylm-border);
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .ayushlm-header-title {
          font-size: 14px;
          font-weight: 600;
          letter-spacing: -0.01em;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .ayushlm-status-dot {
          width: 8px;
          height: 8px;
          border-radius: 4px;
          background: var(--aylm-accent);
          display: inline-block;
        }

        .ayushlm-header-subtitle {
          font-size: 11px;
          color: var(--aylm-muted);
          margin-top: 2px;
        }

        .ayushlm-close-btn {
          background: transparent;
          border: none;
          cursor: pointer;
          color: var(--aylm-muted);
          padding: 4px;
          display: flex;
          border-radius: 6px;
        }

        .ayushlm-close-btn:hover {
          color: var(--aylm-text);
          background: rgba(255, 255, 255, 0.05);
        }

        .ayushlm-messages-list {
          flex: 1;
          padding: 16px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .ayushlm-message {
          max-width: 85%;
          padding: 10px 14px;
          border-radius: 12px;
          font-size: 13px;
          line-height: 1.5;
          word-break: break-word;
        }

        .ayushlm-message.user {
          align-self: flex-end;
          background: var(--aylm-user-bubble);
          color: #ffffff;
          border-bottom-right-radius: 2px;
        }

        .ayushlm-message.assistant {
          align-self: flex-start;
          background: var(--aylm-assistant-bubble);
          color: var(--aylm-text);
          border: 1px solid var(--aylm-border);
          border-bottom-left-radius: 2px;
        }

        .ayushlm-starters {
          display: flex;
          flex-direction: column;
          gap: 6px;
          margin-top: 8px;
        }

        .ayushlm-starter-chip {
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid var(--aylm-border);
          border-radius: 8px;
          padding: 8px 12px;
          font-size: 12px;
          color: var(--aylm-text);
          text-align: left;
          cursor: pointer;
          transition: background 0.15s ease;
        }

        .ayushlm-starter-chip:hover {
          background: rgba(255, 255, 255, 0.08);
        }

        .ayushlm-footer {
          padding: 12px 16px;
          background: var(--aylm-surface);
          border-top: 1px solid var(--aylm-border);
        }

        .ayushlm-input-row {
          display: flex;
          align-items: center;
          gap: 8px;
          background: var(--aylm-bg);
          border: 1px solid var(--aylm-border);
          border-radius: 20px;
          padding: 4px 12px;
        }

        .ayushlm-input-row input {
          flex: 1;
          background: transparent;
          border: none;
          color: var(--aylm-text);
          font-size: 13px;
          padding: 6px 0;
          outline: none;
        }

        .ayushlm-input-row input::placeholder {
          color: var(--aylm-muted);
        }

        .ayushlm-send-btn {
          background: #ffffff;
          color: #000000;
          border: none;
          border-radius: 14px;
          width: 28px;
          height: 28px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: opacity 0.15s ease;
        }

        .ayushlm-send-btn:disabled {
          opacity: 0.3;
          cursor: not-allowed;
        }

        .ayushlm-brand-bar {
          text-align: center;
          font-size: 10px;
          color: var(--aylm-muted);
          margin-top: 6px;
        }

        .ayushlm-brand-bar a {
          color: var(--aylm-muted);
          text-decoration: underline;
        }
      `;

      const style = document.createElement('style');
      style.id = 'ayushlm-widget-styles';
      style.textContent = css;
      document.head.appendChild(style);
    }

    _buildDOM() {
      const container = document.createElement('div');
      container.className = 'ayushlm-widget-container';

      container.innerHTML = `
        <div class="ayushlm-chat-panel" id="ayushlmPanel" role="dialog" aria-label="AyushLM Chat Panel">
          <div class="ayushlm-header">
            <div>
              <div class="ayushlm-header-title">
                <span class="ayushlm-status-dot"></span>
                <span>${this.options.title}</span>
              </div>
              <div class="ayushlm-header-subtitle">${this.options.subtitle}</div>
            </div>
            <button class="ayushlm-close-btn" id="ayushlmCloseBtn" aria-label="Close Chat">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>
          <div class="ayushlm-messages-list" id="ayushlmMessages"></div>
          <div class="ayushlm-footer">
            <form class="ayushlm-input-row" id="ayushlmForm">
              <input type="text" id="ayushlmInput" placeholder="${this.options.placeholder}" autocomplete="off" />
              <button type="submit" class="ayushlm-send-btn" id="ayushlmSendBtn" aria-label="Send Message">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                  <line x1="22" y1="2" x2="11" y2="13"></line>
                  <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                </svg>
              </button>
            </form>
            <div class="ayushlm-brand-bar">
              Powered by <a href="https://ayushlm.pages.dev" target="_blank" rel="noopener noreferrer">AyushLM V1.0</a>
            </div>
          </div>
        </div>

        <button class="ayushlm-launcher-btn" id="ayushlmLauncherBtn" aria-label="Open Chat with AyushLM">
          <svg viewBox="0 0 24 24">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
          </svg>
        </button>
      `;

      document.body.appendChild(container);

      this.dom = {
        container,
        panel: document.getElementById('ayushlmPanel'),
        launcher: document.getElementById('ayushlmLauncherBtn'),
        closeBtn: document.getElementById('ayushlmCloseBtn'),
        messages: document.getElementById('ayushlmMessages'),
        form: document.getElementById('ayushlmForm'),
        input: document.getElementById('ayushlmInput'),
        sendBtn: document.getElementById('ayushlmSendBtn'),
      };
    }

    _bindEvents() {
      this.dom.launcher.addEventListener('click', () => this.toggle());
      this.dom.closeBtn.addEventListener('click', () => this.close());

      this.dom.form.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = this.dom.input.value.trim();
        if (text && !this.isGenerating) {
          this.dom.input.value = '';
          this.sendMessage(text);
        }
      });
    }

    toggle() {
      this.isOpen ? this.close() : this.open();
    }

    open() {
      this.isOpen = true;
      this.dom.panel.classList.add('open');
      this.dom.input.focus();
    }

    close() {
      this.isOpen = false;
      this.dom.panel.classList.remove('open');
    }

    addMessage(role, text) {
      const msg = { role, content: text };
      this.messages.push(msg);

      const el = document.createElement('div');
      el.className = `ayushlm-message ${role}`;
      el.textContent = text;
      this.dom.messages.appendChild(el);

      // Render suggested query chips under greeting
      if (role === 'assistant' && this.messages.length === 1 && this.options.suggestedQueries?.length) {
        const starters = document.createElement('div');
        starters.className = 'ayushlm-starters';
        this.options.suggestedQueries.forEach((q) => {
          const chip = document.createElement('button');
          chip.className = 'ayushlm-starter-chip';
          chip.textContent = q;
          chip.addEventListener('click', () => {
            starters.remove();
            this.sendMessage(q);
          });
          starters.appendChild(chip);
        });
        this.dom.messages.appendChild(starters);
      }

      this.dom.messages.scrollTop = this.dom.messages.scrollHeight;
      return el;
    }

    async sendMessage(query) {
      this.addMessage('user', query);
      this.isGenerating = true;
      this.dom.sendBtn.disabled = true;

      const assistantBubble = this.addMessage('assistant', '...');
      let accumulatedText = '';

      this.abortController = new AbortController();

      try {
        const res = await fetch(this.options.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: this.messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
            stream: true,
          }),
          signal: this.abortController.signal,
        });

        if (!res.ok) {
          throw new Error(`Service returned HTTP ${res.status}`);
        }

        const isStream = res.headers.get('Content-Type')?.includes('text/event-stream');

        if (isStream && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder('utf-8');
          assistantBubble.textContent = '';

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value, { stream: true });
            const lines = chunk.split('\n');

            for (const line of lines) {
              if (line.startsWith('data: ')) {
                const dataStr = line.slice(6).trim();
                if (dataStr === '[DONE]') continue;
                try {
                  const parsed = JSON.parse(dataStr);
                  const delta = parsed.choices?.[0]?.delta?.content || '';
                  accumulatedText += delta;
                  assistantBubble.textContent = accumulatedText;
                  this.dom.messages.scrollTop = this.dom.messages.scrollHeight;
                } catch {
                  // Partial JSON chunk
                }
              }
            }
          }
        } else {
          // Standard JSON response
          const data = await res.json();
          const text = data.choices?.[0]?.message?.content || data.reply || data.response || 'No response returned.';
          assistantBubble.textContent = text;
        }

        // Update stored assistant message
        this.messages[this.messages.length - 1].content = assistantBubble.textContent;
      } catch (err) {
        if (err.name === 'AbortError') {
          assistantBubble.textContent += ' [Cancelled]';
        } else {
          assistantBubble.textContent = `Error: ${err.message || 'Unable to connect to assistant.'}`;
        }
      } finally {
        this.isGenerating = false;
        this.dom.sendBtn.disabled = false;
        this.abortController = null;
        this.dom.messages.scrollTop = this.dom.messages.scrollHeight;
      }
    }
  }

  window.AyushLMWidget = {
    init: function (options) {
      return new AyushLMWidgetController(options);
    },
  };
})(window, document);
