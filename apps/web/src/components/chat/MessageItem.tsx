import React, { useState } from 'react';
import { Copy, Check, RefreshCw, BookOpen, ChevronDown, ChevronUp } from 'lucide-react';
import type { Message } from '../../types';
import { useOptionalTheme } from '../../context/ThemeContext';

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

  // Safe markdown formatting helper (no raw dangerouslySetInnerHTML with untrusted HTML)
  const renderFormattedContent = (text: string) => {
    // Split into code blocks vs regular text
    const parts = text.split(/(```[\s\S]*?```)/g);

    return parts.map((part, index) => {
      if (part.startsWith('```') && part.endsWith('```')) {
        const lines = part.slice(3, -3).trim().split('\n');
        const lang = lines[0].trim();
        const code = (lang && !lang.includes(' ') ? lines.slice(1) : lines).join('\n');

        return (
          <div key={index} className="my-3 rounded-xl overflow-hidden border border-[var(--border-glass)] bg-[var(--code-bg)] font-mono text-xs">
            {lang && (
              <div className="flex items-center justify-between px-3 py-1.5 bg-[var(--code-bg)] border-b border-[var(--border-glass)] text-[var(--code-text)] opacity-85 text-[11px]">
                <span>{lang}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(code)?.catch(() => {});
                  }}
                  className="hover:opacity-100 flex items-center gap-1"
                >
                  <Copy size={12} /> Copy
                </button>
              </div>
            )}
            <pre className="p-3 overflow-x-auto text-[var(--code-text)] leading-relaxed">
              <code>{code}</code>
            </pre>
          </div>
        );
      }

      // Format basic markdown: inline code, bold, bullets, paragraphs
      const paragraphs = part.split('\n\n');
      return paragraphs.map((para, pIdx) => {
        if (!para.trim()) return null;

        // Bullet lists
        if (para.trim().startsWith('- ') || para.trim().startsWith('* ')) {
          const items = para.split('\n').filter((l) => l.trim().startsWith('- ') || l.trim().startsWith('* '));
          return (
            <ul key={`${index}-${pIdx}`} className="list-disc list-inside space-y-1 my-2 text-sm leading-relaxed">
              {items.map((it, iIdx) => (
                <li key={iIdx}>
                  {formatInline(it.replace(/^[-*]\s+/, ''))}
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={`${index}-${pIdx}`} className="text-sm leading-relaxed my-1.5">
            {formatInline(para)}
          </p>
        );
      });
    });
  };

  const formatInline = (text: string) => {
    // Simple inline formatting for bold (`**...**`), inline code (`...`), and italics (`*...*`)
    const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);
    return tokens.map((token, idx) => {
      if (token.startsWith('`') && token.endsWith('`')) {
        return (
          <code
            key={idx}
            className="px-1.5 py-0.5 rounded bg-[var(--code-inline-bg)] text-[var(--code-inline-text)] font-mono text-xs border border-[var(--code-inline-border)]"
          >
            {token.slice(1, -1)}
          </code>
        );
      }
      if (token.startsWith('**') && token.endsWith('**')) {
        return <strong key={idx} className="font-semibold text-[var(--text-primary)]">{token.slice(2, -2)}</strong>;
      }
      if (token.startsWith('*') && token.endsWith('*')) {
        return <em key={idx} className="italic">{token.slice(1, -1)}</em>;
      }
      return token;
    });
  };

  return (
    <div className={`py-4 px-4 sm:px-6 w-full ${isUser ? 'flex justify-end' : 'flex justify-start'}`}>
      <div className={`max-w-3xl w-full ${isUser ? 'flex justify-end' : 'flex justify-start'}`}>
        <div
          className={`flex gap-3 max-w-[85%] sm:max-w-[78%] ${
            isUser ? 'flex-row-reverse' : 'flex-row'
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
          <div className="min-w-0 break-words flex-1 space-y-2">
            <div
              className={`p-4 rounded-2xl ${
                isUser
                  ? 'bg-[var(--bg-surface-hover)] text-[var(--text-primary)] border border-[var(--border-glass)]'
                  : 'bg-[var(--bg-glass)] text-[var(--text-primary)] border border-[var(--border-glass)] shadow-sm'
              }`}
            >
              <div className={`prose max-w-none ${effectiveTheme === 'dark' ? 'prose-invert' : ''}`}>
                {renderFormattedContent(message.content)}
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
