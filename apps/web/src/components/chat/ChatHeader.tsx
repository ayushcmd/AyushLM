import React from 'react';
import { PanelLeftOpen, Lock, ShieldCheck, Clock } from 'lucide-react';
import { useChat } from '../../context/ChatContext';
import { useAuth } from '../../context/AuthContext';

interface ChatHeaderProps {
  onToggleSidebar: () => void;
}

export const ChatHeader: React.FC<ChatHeaderProps> = ({ onToggleSidebar }) => {
  const { isTemporary } = useChat();
  const { authenticated } = useAuth();

  return (
    <header className="h-14 border-b border-[var(--border-glass)] px-4 flex items-center justify-between bg-[var(--bg-primary)]/80 backdrop-blur-md shrink-0">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] lg:hidden"
          aria-label="Open sidebar"
        >
          <PanelLeftOpen size={18} />
        </button>

        <div className="flex items-center gap-2">
          <img src="/branding/logo.webp" alt="AyushLM" className="w-5 h-5 rounded object-contain" />
          <span className="font-semibold text-sm text-[var(--text-primary)]">AyushLM</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-glass)] font-mono">
            v1.0 (ayushlm-v1)
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {isTemporary && (
          <span className="flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-amber-950/40 text-amber-300 border border-amber-800/50">
            <Clock size={12} /> Temporary Chat
          </span>
        )}

        {authenticated ? (
          <span className="flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-emerald-950/40 text-emerald-300 border border-emerald-800/50 font-medium">
            <Lock size={12} /> Owner Mode (Private Knowledge Unlocked)
          </span>
        ) : (
          <span className="hidden sm:flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-glass)]">
            <ShieldCheck size={12} /> Public Knowledge Scope
          </span>
        )}
      </div>
    </header>
  );
};
