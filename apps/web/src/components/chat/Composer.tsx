import React, { useState, useRef, useEffect } from 'react';
import { ArrowUp, Square, Lock, Globe } from 'lucide-react';
import { useChat } from '../../context/ChatContext';
import { useAuth } from '../../context/AuthContext';

export const Composer: React.FC = () => {
  const { sendMessage, isStreaming, stopGeneration } = useChat();
  const { authenticated } = useAuth();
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
    sendMessage(text);
    setText('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 pb-4 sm:pb-6">
      <div className="glass-composer relative flex flex-col p-2">
        <textarea
          ref={textareaRef}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask anything about Ayush Raj..."
          className="w-full bg-transparent px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none resize-none max-h-44 min-h-[44px]"
        />

        <div className="flex items-center justify-between px-2 pt-1 border-t border-[var(--border-glass)] text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-1.5">
            {authenticated ? (
              <span className="flex items-center gap-1 text-[11px] text-emerald-400">
                <Lock size={11} /> Owner Scope Active
              </span>
            ) : (
              <span className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <Globe size={11} /> Public Scope
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] text-[var(--text-muted)]">
              {text.length > 0 && `${text.length} chars`}
            </span>

            {isStreaming ? (
              <button
                type="button"
                onClick={stopGeneration}
                className="w-8 h-8 rounded-full bg-neutral-200 text-neutral-900 flex items-center justify-center hover:bg-white active:scale-95 transition-all shadow-md"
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
                className="w-8 h-8 rounded-full bg-[#F5F5F5] text-[#101010] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center hover:bg-white active:scale-95 transition-all shadow-md"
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
