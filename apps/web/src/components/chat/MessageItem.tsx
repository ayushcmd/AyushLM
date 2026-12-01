import React, { useState } from 'react';
import { Copy, Check, RefreshCw, BookOpen, ChevronDown, ChevronUp } from 'lucide-react';
import type { Message } from '../../types';
import { useOptionalTheme } from '../../context/ThemeContext';
import { MarkdownMessage } from '../../utils/markdown';

interface MessageItemProps {
  message: Message;
  isStreaming?: boolean;
  onRegenerate?: () => void;
}

export const MessageItem: React.FC<MessageItemProps> = ({ message, isStreaming = false, onRegenerate }) => {
  const [copied, setCopied] = useState(false);
  const [showCitations, setShowCitations] = useState(false);
  const effectiveTheme = useOptionalTheme()?.effectiveTheme ?? 'dark';

  const isUser = message.role === 'user';

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be restricted in sandboxed iframe contexts
    }
  };

  return (
    <div className={`py-3.5 px-3 sm:px-6 w-full ${isUser ? 'flex justify-end' : 'flex justify-start'}`}>
      <div className={`max-w-4xl w-full ${isUser ? 'flex justify-end' : 'flex justify-start'}`}>
        <div
          className={`flex gap-3 ${
            isUser
              ? 'flex-row-reverse max-w-[88%] sm:max-w-[70%]'
              : 'flex-row w-full max-w-[96%] sm:max-w-[90%]'
          }`}
        >
          {/* Avatar */}
          <div className="shrink-0 mt-0.5">
            {isUser ? (
              <div className="w-7 h-7 rounded-lg bg-[var(--user-avatar-bg)] text-[var(--user-avatar-ink)] flex items-center justify-center text-xs font-semibold">
                U
              </div>
            ) : (
              <img
                src="/branding/logo.webp"
                alt="AyushLM"
                className="w-8 h-8 object-contain"
              />
            )}
          </div>

          {/* Content bubble */}
          <div className={`min-w-0 break-words space-y-2 ${isUser ? 'flex-1' : 'flex-1 max-w-[48rem]'}`}>
            <div
              className={`rounded-2xl ${
                isUser
                  ? 'px-4 py-3 bg-[var(--bg-surface-hover)] text-[var(--text-primary)] border border-[var(--border-glass)]'
                  : 'px-4 py-3.5 sm:px-5 sm:py-4 bg-[var(--bg-glass)] text-[var(--text-primary)] border border-[var(--border-glass)] shadow-sm'
              }`}
            >
              <div className={`assistant-prose max-w-none ${effectiveTheme === 'dark' ? 'prose-invert' : ''}`}>
                <MarkdownMessage content={message.content} isStreaming={isStreaming} />
                {isStreaming && (
                  <span className="inline-block w-2 h-4 ml-1 bg-neutral-400 animate-pulse align-middle" />
                )}
              </div>
            </div>

            {/* Citations if present */}
            {message.citations && message.citations.length > 0 && (
              <div className="text-xs">
                <button
                  type="button"
                  onClick={() => setShowCitations(!showCitations)}
                  className="flex items-center gap-1.5 text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors px-2 py-1 rounded-md"
                >
                  <BookOpen size={12} />
                  <span>{message.citations.length} Grounded References</span>
                  {showCitations ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </button>

                {showCitations && (
                  <div className="mt-1.5 p-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-glass)] space-y-1">
                    {message.citations.map((c, i) => (
                      <div key={i} className="text-[11px] text-[var(--text-secondary)] flex items-start gap-1">
                        <span className="font-mono text-[var(--text-muted)]">[{i + 1}]</span>
                        <span className="font-medium text-[var(--text-primary)]">{c.title}</span>
                        {c.category && <span className="text-[var(--text-muted)]">({c.category})</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Actions for Assistant */}
            {!isUser && !isStreaming && (
              <div className="flex items-center gap-2 pt-0.5 text-xs text-[var(--text-muted)]">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex items-center gap-1 p-1 hover:text-[var(--text-secondary)] transition-colors"
                  title="Copy message"
                >
                  {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>

                {onRegenerate && (
                  <button
                    type="button"
                    onClick={onRegenerate}
                    className={`flex items-center gap-1 p-1 transition-colors ${
                      message.status === 'error'
                        ? 'text-amber-400 hover:text-amber-300 font-medium'
                        : 'hover:text-[var(--text-secondary)]'
                    }`}
                    title={message.status === 'error' ? 'Retry generation' : 'Regenerate response'}
                  >
                    <RefreshCw size={13} />
                    <span>{message.status === 'error' ? 'Retry' : 'Regenerate'}</span>
                  </button>
                )}

                {message.latencyMs !== undefined && (
                  <span
                    className="text-[10px] text-[var(--text-muted)] ml-auto font-mono"
                    title={
                      message.firstTokenMs !== undefined
                        ? `First visible token: ${(message.firstTokenMs / 1000).toFixed(2)}s | Total completion: ${(message.latencyMs / 1000).toFixed(2)}s`
                        : `Total completion duration: ${(message.latencyMs / 1000).toFixed(2)}s`
                    }
                  >
                    {message.firstTokenMs !== undefined && message.latencyMs > 800
                      ? `TTFT ${(message.firstTokenMs / 1000).toFixed(2)}s • ${(message.latencyMs / 1000).toFixed(2)}s`
                      : `${(message.latencyMs / 1000).toFixed(2)}s`}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
