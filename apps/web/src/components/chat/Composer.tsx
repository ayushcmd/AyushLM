import React, { useState, useRef, useEffect } from 'react';
import { ArrowUp, Square, Lock, Globe, AudioLines, Settings, ExternalLink } from 'lucide-react';
import { useChat } from '../../context/ChatContext';
import { useAuth } from '../../context/AuthContext';
import { FULL_APP_URL } from '../../utils/embed';

interface ComposerProps {
  onOpenVoice?: () => void;
  onOpenSettings?: () => void;
  embedded?: boolean;
  voiceActive?: boolean;
  fullAppUrl?: string;
  onSendMessage?: (text: string) => void;
}

export const Composer: React.FC<ComposerProps> = ({
  onOpenVoice,
  onOpenSettings,
  embedded = false,
  voiceActive = false,
  fullAppUrl = FULL_APP_URL,
  onSendMessage,
}) => {
  const { sendMessage, isStreaming, stopGeneration } = useChat();
  const { authenticated } = useAuth();
  const isOwnerActive = !embedded && authenticated;
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize textarea height as content expands
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  }, [text]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Send on Enter (without Shift)
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleSubmit = () => {
    if (!text.trim() || isStreaming) return;
    (onSendMessage ?? sendMessage)(text);
    setText('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  return (
    <div className="composer-wrap">
      <div className="glass-composer relative flex flex-col">
        <textarea
          ref={textareaRef}
          rows={1}
          aria-label="Message"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask AyushLM anything..."
          className="w-full bg-transparent px-1 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none resize-none max-h-44 min-h-[44px]"
        />

        <div
          className={`flex items-center justify-between px-1.5 sm:px-2 pt-1.5 border-t ${
            embedded ? 'border-[var(--divider-glass)]' : 'border-[var(--border-glass)]'
          } text-xs text-[var(--text-muted)]`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {isOwnerActive ? (
              <span className="flex items-center gap-1 text-[11px] text-emerald-400">
                <Lock size={11} /> Owner Scope Active
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <Globe size={12} className="text-[var(--accent)]" /> Public Scope
              </span>
            )}

            {embedded && (
              <div className="flex items-center gap-0.5 pl-1 border-l border-[var(--divider-glass)]">
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="inline-flex items-center justify-center w-6 h-6 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
                    title="Appearance settings"
                    aria-label="Appearance settings"
                  >
                    <Settings size={12} />
                  </button>
                )}
                <a
                  href={fullAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center w-6 h-6 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
                  title="Open Full AyushLM in a new tab"
                  aria-label="Open Full AyushLM"
                >
                  <ExternalLink size={12} />
                </a>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] text-[var(--text-muted)]">
              {text.length > 0 && `${text.length} chars`}
            </span>

            {onOpenVoice && !isStreaming && !voiceActive && (
              <button
                type="button"
                onClick={onOpenVoice}
                className="w-9 h-9 rounded-full flex items-center justify-center border border-[var(--border-glass)] bg-[var(--bg-glass)] text-[var(--text-primary)] hover:border-[var(--border-glass-hover)] hover:bg-[var(--bg-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] transition-all"
                title="AyushLM Live Voice"
                aria-label="Open AyushLM Live voice"
              >
                <AudioLines size={15} />
              </button>
            )}

            {isStreaming ? (
              <button
                type="button"
                onClick={stopGeneration}
                className={`composer-action flex items-center justify-center active:scale-95 transition-all shadow-md ${
                  embedded ? '' : 'hover:bg-white'
                }`}
                title="Stop generation"
                aria-label="Stop generation"
              >
                <Square size={14} className="fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!text.trim()}
                className={`composer-action disabled:cursor-not-allowed flex items-center justify-center active:scale-95 transition-all shadow-md ${
                  embedded ? '' : 'hover:bg-white'
                }`}
                title="Send message"
                aria-label="Send message"
              >
                <ArrowUp size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
