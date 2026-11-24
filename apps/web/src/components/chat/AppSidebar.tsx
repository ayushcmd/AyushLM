import React, { useState } from 'react';
import {
  SquarePen,
  Search,
  Pin,
  Trash2,
  Download,
  Edit2,
  MoreHorizontal,
  LayoutDashboard,
  LogIn,
  LogOut,
  Settings,
  Sun,
  Moon,
  Monitor,
  PanelLeftClose,
  Lock,
} from 'lucide-react';
import { useChat } from '../../context/ChatContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useRouter } from '../../router/Router';
import * as db from '../../storage/db';
import type { Conversation } from '../../types';

interface AppSidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  onOpenSettings: () => void;
}

export const AppSidebar: React.FC<AppSidebarProps> = ({ isOpen, onToggle, onOpenSettings }) => {
  const {
    conversations,
    activeConversation,
    loadConversation,
    newChat,
    deleteConversation,
    pinConversation,
    renameConversation,
  } = useChat();
  const { authenticated, user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { navigate } = useRouter();

  const [searchQuery, setSearchQuery] = useState('');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  // Group conversations chronologically
  const now = Date.now();
  const oneDay = 86400000;
  const filtered = conversations.filter((c) =>
    c.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const pinned = filtered.filter((c) => c.isPinned);
  const unpinned = filtered.filter((c) => !c.isPinned);

  const today = unpinned.filter((c) => now - c.updatedAt < oneDay);
  const yesterday = unpinned.filter((c) => now - c.updatedAt >= oneDay && now - c.updatedAt < 2 * oneDay);
  const prev7d = unpinned.filter((c) => now - c.updatedAt >= 2 * oneDay && now - c.updatedAt < 7 * oneDay);
  const prev30d = unpinned.filter((c) => now - c.updatedAt >= 7 * oneDay && now - c.updatedAt < 30 * oneDay);
  const older = unpinned.filter((c) => now - c.updatedAt >= 30 * oneDay);

  const handleExport = async (c: Conversation) => {
    try {
      const md = await db.exportConversationAsMarkdown(c.id);
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${c.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.md`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error('Failed to export conversation', e);
    }
  };

  const handleRenameSubmit = async (id: string) => {
    if (renameText.trim()) {
      await renameConversation(id, renameText.trim());
    }
    setRenamingId(null);
  };

  const cycleTheme = () => {
    if (theme === 'dark') setTheme('light');
    else if (theme === 'light') setTheme('system');
    else setTheme('dark');
  };

  const renderConversationGroup = (title: string, items: Conversation[]) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-1 mb-4">
        <h3 className="px-3 text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
          {title}
        </h3>
        {items.map((conv) => {
          const isActive = activeConversation?.id === conv.id;
          return (
            <div
              key={conv.id}
              className={`group relative flex items-center justify-between px-3 py-2 rounded-xl text-sm transition-all cursor-pointer ${
                isActive
                  ? 'bg-[var(--bg-surface-hover)] text-[var(--text-primary)] font-medium border border-[var(--border-glass)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
              }`}
              onClick={() => {
                navigate(`/chat/${conv.id}`);
                loadConversation(conv.id);
              }}
            >
              {renamingId === conv.id ? (
                <input
                  type="text"
                  autoFocus
                  value={renameText}
                  onChange={(e) => setRenameText(e.target.value)}
                  onBlur={() => handleRenameSubmit(conv.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleRenameSubmit(conv.id);
                    if (e.key === 'Escape') setRenamingId(null);
                  }}
                  className="w-full bg-transparent border-b border-neutral-400 focus:outline-none text-sm text-[var(--text-primary)]"
                  onClick={(e) => e.stopPropagation()}
                />
              ) : (
                <span className="truncate flex-1 pr-2">{conv.title}</span>
              )}

              {conv.isPinned && <Pin size={12} className="text-neutral-400 shrink-0 mr-1" />}

              {/* Context Actions Toggle */}
              <div
                className={`relative shrink-0 ${isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} transition-opacity`}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setMenuOpenId(menuOpenId === conv.id ? null : conv.id)}
                  className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  aria-label="Conversation options"
                >
                  <MoreHorizontal size={14} />
                </button>

                {menuOpenId === conv.id && (
                  <div className="absolute right-0 top-full mt-1 w-36 bg-[var(--bg-surface)] border border-[var(--border-glass)] rounded-xl shadow-xl py-1 z-50 text-xs text-[var(--text-primary)] backdrop-blur-md">
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(conv.id);
                        setRenameText(conv.title);
                        setMenuOpenId(null);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-[var(--bg-surface-hover)]"
                    >
                      <Edit2 size={13} /> Rename
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        pinConversation(conv.id);
                        setMenuOpenId(null);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-[var(--bg-surface-hover)]"
                    >
                      <Pin size={13} /> {conv.isPinned ? 'Unpin' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleExport(conv);
                        setMenuOpenId(null);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-[var(--bg-surface-hover)]"
                    >
                      <Download size={13} /> Export .md
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteConversation(conv.id);
                        setMenuOpenId(null);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 text-red-400 hover:bg-red-950/40"
                    >
                      <Trash2 size={13} /> Delete
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <aside
      className={`fixed lg:static inset-y-0 left-0 z-40 w-72 bg-[var(--sidebar-bg)] border-r border-[var(--border-glass)] flex flex-col transition-transform duration-200 ease-in-out ${
        isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
      }`}
    >
      {/* 1. Header with Logo & New Chat */}
      <div className="p-4 border-b border-[var(--border-glass)] flex items-center justify-between">
        <div
          className="flex items-center gap-2.5 cursor-pointer"
          onClick={() => {
            navigate('/');
            newChat();
          }}
        >
          <img src="/branding/logo.webp" alt="AyushLM" className="w-8 h-8 rounded-lg object-contain shadow-sm" />
          <img src="/branding/wordmark.webp" alt="AyushLM" className="h-4 object-contain opacity-90" />
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              navigate('/');
              newChat();
            }}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors"
            title="New Chat"
            aria-label="New chat"
          >
            <SquarePen size={18} />
          </button>
          <button
            type="button"
            onClick={onToggle}
            className="lg:hidden p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            aria-label="Close sidebar"
          >
            <PanelLeftClose size={18} />
          </button>
        </div>
      </div>

      {/* 2. Search chats */}
      <div className="p-3 border-b border-[var(--border-glass)]">
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            placeholder="Search conversations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-glass)] rounded-lg placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-glass-hover)]"
          />
        </div>
      </div>

      {/* 3. Conversation History List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1">
        {renderConversationGroup('Pinned', pinned)}
        {renderConversationGroup('Today', today)}
        {renderConversationGroup('Yesterday', yesterday)}
        {renderConversationGroup('Previous 7 Days', prev7d)}
        {renderConversationGroup('Previous 30 Days', prev30d)}
        {renderConversationGroup('Older', older)}
        {filtered.length === 0 && (
          <div className="text-center py-8 text-xs text-[var(--text-muted)]">
            {searchQuery ? 'No matching conversations.' : 'No conversations yet.'}
          </div>
        )}
      </div>

      {/* 4. Footer & Account State */}
      <div className="p-3 border-t border-[var(--border-glass)] space-y-1.5 bg-[var(--bg-surface)]/50 backdrop-blur-md">
        {authenticated ? (
          <div className="space-y-1 mb-2">
            <div className="flex items-center justify-between px-2 py-1 text-xs">
              <span className="flex items-center gap-1.5 font-medium text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                {user?.name || 'Ayush Raj'}
              </span>
              <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider flex items-center gap-0.5">
                <Lock size={10} /> Owner
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/studio')}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-surface-hover)] text-[var(--text-primary)] border border-[var(--border-glass)] hover:border-[var(--border-glass-hover)] transition-all"
            >
              <LayoutDashboard size={14} /> AyushLM Studio
            </button>
            <button
              type="button"
              onClick={logout}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-red-400 hover:bg-red-950/30 transition-all"
            >
              <LogOut size={14} /> Log Out
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-glass)] hover:text-[var(--text-primary)] hover:border-[var(--border-glass-hover)] transition-all mb-2"
          >
            <LogIn size={14} /> Owner Login
          </button>
        )}

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={onOpenSettings}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] text-xs flex items-center gap-1.5"
            title="Settings"
          >
            <Settings size={15} /> Settings
          </button>
          <button
            type="button"
            onClick={cycleTheme}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            title={`Current theme: ${theme} (Click to toggle)`}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Moon size={15} /> : theme === 'light' ? <Sun size={15} /> : <Monitor size={15} />}
          </button>
        </div>
      </div>
    </aside>
  );
};
