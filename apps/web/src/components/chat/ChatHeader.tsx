import React from 'react';
import {
  PanelLeftOpen,
  Lock,
  ShieldCheck,
  Clock,
  SquarePen,
  Settings,
  ExternalLink,
} from 'lucide-react';
import { useChat } from '../../context/ChatContext';
import { useAuth } from '../../context/AuthContext';
import { FULL_APP_URL } from '../../utils/embed';

interface ChatHeaderProps {
  onToggleSidebar?: () => void;
  embedded?: boolean;
  onNewChat?: () => void;
  onOpenSettings?: () => void;
  fullAppUrl?: string;
}

export const ChatHeader: React.FC<ChatHeaderProps> = ({
  onToggleSidebar,
  embedded = false,
  onNewChat,
  onOpenSettings,
  fullAppUrl = FULL_APP_URL,
}) => {
  const { isTemporary } = useChat();
  const { authenticated } = useAuth();

  if (embedded) {
    return (
      <header className="glass-panel chat-header chat-header-embed px-3 sm:px-5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <img src="/branding/logo.webp" alt="AyushLM" className="w-6 h-6 object-contain shrink-0" />
          <span className="font-semibold text-sm sm:text-base text-[var(--text-primary)] truncate">
            AyushLM
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onNewChat && (
            <button
              type="button"
              onClick={onNewChat}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] border border-transparent hover:border-[var(--border-glass)] transition-colors"
              title="New Chat"
              aria-label="New chat"
            >
              <SquarePen size={15} />
              <span className="hidden sm:inline">New Chat</span>
            </button>
          )}

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center justify-center p-2 min-w-[36px] min-h-[36px] rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] border border-transparent hover:border-[var(--border-glass)] transition-colors"
              title="Appearance settings"
              aria-label="Appearance settings"
            >
              <Settings size={15} />
            </button>
          )}

          <a
            href={fullAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-xl text-xs font-medium bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-glass)] hover:border-[var(--border-glass-hover)] hover:bg-[var(--bg-surface-hover)] transition-colors"
            title="Open Full AyushLM in a new tab"
            aria-label="Open Full AyushLM"
          >
            <span className="hidden sm:inline">Open Full AyushLM</span>
            <span className="sm:hidden">Full App</span>
            <ExternalLink size={13} />
          </a>
        </div>
      </header>
    );
  }

  return (
    <header className="glass-panel chat-header px-4 sm:px-6 flex items-center justify-between shrink-0">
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
          <img src="/branding/logo.webp" alt="AyushLM" className="lg:hidden w-5 h-5 object-contain" />
          <span className="font-semibold text-base text-[var(--text-primary)]">AyushLM</span>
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
