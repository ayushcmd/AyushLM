/**
 * AyushLM V1.0 — Reusable Reference Chat Widget
 * 
 * Embeddable, zero-dependency, accessible conversational AI widget.
 * Designed for external websites (e.g., Ayush Raj's portfolio, research blogs, and project sites).
 * 
 * SECURITY ARCHITECTURE & CREDENTIAL POLICY:
 * - Communicates with an application backend proxy (e.g. `/api/chat`) or public endpoint.
 * - NEVER accepts or requires permanent secret API keys in client-side browser JavaScript or HTML data attributes.
 * - Secret Developer API keys (`aylm_*`) must reside strictly in server-side environment secrets.
 * - Supports real-time Server-Sent Events (SSE) streaming with AbortController cancellation and citations.
 * 
 * Usage (Declarative):
 *   <script src="https://ayushlm.pages.dev/widget/ayushlm-widget.js" data-endpoint="/api/chat" defer></script>
 * 
 * Usage (Programmatic):
 *   <script src="https://ayushlm.pages.dev/widget/ayushlm-widget.js" defer></script>
 *   <script>
 *     document.addEventListener('DOMContentLoaded', () => {
 *       AyushLMWidget.init({
 *         endpoint: '/api/chat', // Your server-side proxy route
 *         title: 'AyushLM Assistant',
 *         placeholder: 'Ask about Ayush Raj...',
 *         theme: 'dark'
 *       });
 *     });
 *   </script>
 */

(function (window, document) {
  'use strict';

  const DEFAULT_OPTIONS = {
    endpoint: '/api/chat', // Application backend proxy or serverless forwarder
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

      // Credential Safety Guardrail: Strip client-side API keys and warn developer
      if (this.options.apiKey || this.options['data-api-key']) {
        console.warn(
          '[AyushLM Security Warning]: API keys must NEVER be exposed in client-side HTML or browser JavaScript! ' +
          'Configure a server-side proxy (/api/chat) or serverless function that attaches the key securely from environment variables. ' +
          'Client-side API key has been stripped to prevent credential exposure.'
        );
        delete this.options.apiKey;
        delete this.options['data-api-key'];
      }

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
          --aylm-danger: #ef4444;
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
          max-width: calc(100vw - 32px);
          max-height: calc(100vh - 120px);
          background: var(--aylm-bg);
          border: 1px solid var(--aylm-border);
          border-radius: 16px;
          box-shadow: 0 16px 48px rgba(0, 0, 0, 0.6);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          opacity: 0;
          pointer-events: none;
          transform: translateY(16px) scale(0.98);
          transition: opacity 0.2s ease, transform 0.2s ease;
        }

        .ayushlm-chat-panel.open {
          opacity: 1;
          pointer-events: auto;
          transform: translateY(0) scale(1);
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
          font-size: 15px;
          font-weight: 600;
          margin: 0;
          color: var(--aylm-primary);
        }

        .ayushlm-header-subtitle {
          font-size: 11px;
          color: var(--aylm-muted);
          margin: 2px 0 0 0;
        }

        .ayushlm-close-btn {
          background: transparent;
          border: none;
          color: var(--aylm-muted);
          cursor: pointer;
          padding: 4px;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: color 0.15s ease, background 0.15s ease;
        }

        .ayushlm-close-btn:hover {
          color: var(--aylm-text);
          background: rgba(255, 255, 255, 0.05);
        }

        .ayushlm-close-btn svg {
          width: 18px;
          height: 18px;
          stroke: currentColor;
          stroke-width: 2;
          fill: none;
        }

        .ayushlm-messages {
          flex: 1;
          overflow-y: auto;
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .ayushlm-message {
          max-width: 85%;
          padding: 10px 14px;
          border-radius: 12px;
          font-size: 13.5px;
          line-height: 1.5;
          word-break: break-word;
          white-space: pre-wrap;
        }

        .ayushlm-message.user {
          align-self: flex-end;
          background: var(--aylm-user-bubble);
          color: #ffffff;
          border-bottom-right-radius: 4px;
        }

        .ayushlm-message.assistant {
          align-self: flex-start;
          background: var(--aylm-assistant-bubble);
          color: var(--aylm-text);
          border: 1px solid var(--aylm-border);
          border-bottom-left-radius: 4px;
        }

        .ayushlm-starters {
          display: flex;
          flex-direction: column;
          gap: 6px;
          margin-top: 4px;
        }

        .ayushlm-starter-chip {
          background: var(--aylm-surface);
          border: 1px solid var(--aylm-border);
          color: var(--aylm-text);
          padding: 8px 12px;
          border-radius: 8px;
          font-size: 12px;
          text-align: left;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease;
        }

        .ayushlm-starter-chip:hover {
          background: rgba(255, 255, 255, 0.08);
          border-color: rgba(255, 255, 255, 0.2);
        }

        .ayushlm-citations-box {
          margin-top: 8px;
          padding-top: 8px;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          font-size: 11px;
        }

        .ayushlm-citations-title {
          font-weight: 600;
          color: var(--aylm-muted);
          margin-bottom: 4px;
          display: flex;
          align-items: center;
          gap: 4px;
        }

        .ayushlm-citation-tag {
          display: inline-block;
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid var(--aylm-border);
          color: #a3a3a3;
          padding: 2px 6px;
          border-radius: 4px;
          margin-right: 4px;
          margin-bottom: 4px;
          font-size: 10.5px;
        }

        .ayushlm-input-container {
          padding: 12px 16px;
          background: var(--aylm-surface);
          border-top: 1px solid var(--aylm-border);
        }

        .ayushlm-input-form {
          display: flex;
          gap: 8px;
          align-items: center;
        }

        .ayushlm-input {
          flex: 1;
          background: #141414;
          border: 1px solid var(--aylm-border);
          border-radius: 8px;
          padding: 10px 12px;
          font-size: 13px;
          color: var(--aylm-text);
          outline: none;
          transition: border-color 0.15s ease;
        }

        .ayushlm-input:focus {
          border-color: rgba(255, 255, 255, 0.3);
        }

        .ayushlm-action-btn {
          background: #ffffff;
          color: #000000;
          border: none;
          border-radius: 8px;
          width: 36px;
          height: 36px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: opacity 0.15s ease;
          flex-shrink: 0;
        }

        .ayushlm-action-btn:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }

        .ayushlm-action-btn.stop {
          background: var(--aylm-danger);
          color: #ffffff;
        }

        .ayushlm-action-btn svg {
          width: 16px;
          height: 16px;
          fill: currentColor;
        }

        .ayushlm-brand-bar {
          text-align: center;
          font-size: 10px;
          color: var(--aylm-muted);
          margin-top: 6px;
        }

        .ayushlm-brand-bar a {
          color: inherit;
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
        <div class="ayushlm-chat-panel" id="ayushlmPanel" role="dialog" aria-label="${this.options.title}">
          <div class="ayushlm-header">
            <div>
              <h3 class="ayushlm-header-title">${this.options.title}</h3>
              <p class="ayushlm-header-subtitle">${this.options.subtitle}</p>
            </div>
            <button class="ayushlm-close-btn" id="ayushlmCloseBtn" aria-label="Close Chat">
              <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>

          <div class="ayushlm-messages" id="ayushlmMessages"></div>

          <div class="ayushlm-input-container">
            <form class="ayushlm-input-form" id="ayushlmForm">
              <input 
                type="text" 
                class="ayushlm-input" 
                id="ayushlmInput" 
                placeholder="${this.options.placeholder}"
                maxlength="1000"
                autocomplete="off"
              />
              <button type="submit" class="ayushlm-action-btn" id="ayushlmActionBtn" aria-label="Send Message">
                <svg viewBox="0 0 24 24">
                  <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"></path>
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
        actionBtn: document.getElementById('ayushlmActionBtn'),
      };
    }

    _bindEvents() {
      this.dom.launcher.addEventListener('click', () => this.toggle());
      this.dom.closeBtn.addEventListener('click', () => this.close());

      this.dom.form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (this.isGenerating) {
          // If already generating, clicking the action button cancels generation
          this.cancel();
          return;
        }

        const text = this.dom.input.value.trim();
        if (text) {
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

    cancel() {
      if (this.abortController) {
        this.abortController.abort();
      }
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

    _renderCitations(bubble, citations) {
      if (!citations || !citations.length) return;
      const box = document.createElement('div');
      box.className = 'ayushlm-citations-box';
      box.innerHTML = '<div class="ayushlm-citations-title">Verified Sources:</div>';

      citations.slice(0, 4).forEach((c) => {
        const tag = document.createElement('span');
        tag.className = 'ayushlm-citation-tag';
        tag.textContent = c.title || c.heading || c.id || 'Knowledge Record';
        box.appendChild(tag);
      });

      bubble.appendChild(box);
      this.dom.messages.scrollTop = this.dom.messages.scrollHeight;
    }

    _setGeneratingState(generating) {
      this.isGenerating = generating;
      if (generating) {
        this.dom.actionBtn.classList.add('stop');
        this.dom.actionBtn.setAttribute('aria-label', 'Stop Generating');
        this.dom.actionBtn.innerHTML = '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12"></rect></svg>';
      } else {
        this.dom.actionBtn.classList.remove('stop');
        this.dom.actionBtn.setAttribute('aria-label', 'Send Message');
        this.dom.actionBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"></path></svg>';
        this.dom.input.disabled = false;
        this.dom.input.focus();
      }
    }

    async sendMessage(query) {
      if (this.isGenerating || !query.trim()) return;

      this.addMessage('user', query);
      this._setGeneratingState(true);

      const assistantBubble = this.addMessage('assistant', '...');
      let accumulatedText = '';
      let citationsList = null;

      this.abortController = new AbortController();

      try {
        const historyMessages = this.messages.slice(0, -1).slice(-6).map((m) => ({ role: m.role, content: m.content }));

        const res = await fetch(this.options.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: historyMessages,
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
                  if (delta) {
                    accumulatedText += delta;
                    assistantBubble.textContent = accumulatedText;
                    this.dom.messages.scrollTop = this.dom.messages.scrollHeight;
                  }
                  if (parsed.citations && !citationsList) {
                    citationsList = parsed.citations;
                  } else if (parsed.ayushlm_metadata?.sources && !citationsList) {
                    citationsList = parsed.ayushlm_metadata.sources;
                  }
                } catch {
                  // Partial JSON chunk
                }
              }
            }
          }
        } else {
          // Standard JSON response (e.g. non-streaming proxy or public chat)
          const data = await res.json();
          const text =
            data.choices?.[0]?.message?.content ||
            data.answer ||
            data.reply ||
            data.response ||
            'No response returned.';
          assistantBubble.textContent = text;
          if (data.sources || data.citations) {
            citationsList = data.sources || data.citations;
          }
        }

        // Render citations if available
        if (citationsList && citationsList.length > 0) {
          this._renderCitations(assistantBubble, citationsList);
        }

        // Update stored assistant message
        this.messages[this.messages.length - 1].content = accumulatedText || assistantBubble.textContent;
      } catch (err) {
        if (err.name === 'AbortError') {
          assistantBubble.textContent = accumulatedText ? `${accumulatedText} [Cancelled]` : '[Request cancelled]';
        } else {
          assistantBubble.textContent = `Error: ${err.message || 'Unable to connect to assistant.'}`;
        }
      } finally {
        this._setGeneratingState(false);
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

  // Declarative script tag auto-initialization
  if (typeof document !== 'undefined') {
    const currentScript = document.currentScript;
    if (currentScript) {
      const endpoint = currentScript.getAttribute('data-endpoint') || currentScript.getAttribute('data-proxy-url');
      const theme = currentScript.getAttribute('data-theme') || 'dark';
      const autoInit = currentScript.getAttribute('data-auto-init');

      // Security check on script tag: warn if data-api-key was provided
      if (currentScript.getAttribute('data-api-key')) {
        console.warn(
          '[AyushLM Security Warning]: API keys must NEVER be placed in script tag data-api-key attributes! ' +
          'Configure a server-side proxy (/api/chat) that injects the key from environment variables.'
        );
      }

      if (endpoint || autoInit === 'true') {
        const initFn = () => {
          window.AyushLMWidget.init({
            endpoint: endpoint || '/api/chat',
            theme: theme,
          });
        };

        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', initFn);
        } else {
          initFn();
        }
      }
    }
  }
})(window, document);
