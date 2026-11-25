import React from 'react';
import {
  LayoutDashboard,
  Database,
  RefreshCw,
  KeyRound,
  Terminal,
  BarChart3,
  CheckCircle2,
  Cpu,
  Settings,
  ArrowLeft,
  LogOut,
  Lock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRouter } from '../../router/Router';
import { Button } from '../ui/Button';

interface StudioLayoutProps {
  children: React.ReactNode;
  activeTab: string;
}

export const StudioLayout: React.FC<StudioLayoutProps> = ({ children, activeTab }) => {
  const { authenticated, user, logout } = useAuth();
  const { navigate } = useRouter();

  if (!authenticated) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[var(--bg-primary)] text-center space-y-4">
        <Lock size={32} className="text-neutral-400" />
        <h2 className="text-xl font-bold text-[var(--text-primary)]">Protected Studio Access</h2>
        <p className="text-sm text-[var(--text-secondary)] max-w-sm">
          AyushLM Studio requires authenticated owner access.
        </p>
        <Button variant="primary" onClick={() => navigate('/login')}>
          Go to Owner Login
        </Button>
      </div>
    );
  }

  const navItems = [
    { id: 'overview', label: 'Overview', path: '/studio', icon: <LayoutDashboard size={16} /> },
    { id: 'knowledge', label: 'Knowledge Base', path: '/studio/knowledge', icon: <Database size={16} /> },
    { id: 'datasets', label: 'Datasets & Sync', path: '/studio/datasets', icon: <RefreshCw size={16} /> },
    { id: 'api-keys', label: 'API Keys', path: '/studio/api-keys', icon: <KeyRound size={16} /> },
    { id: 'playground', label: 'Playground', path: '/studio/playground', icon: <Terminal size={16} /> },
    { id: 'analytics', label: 'Analytics', path: '/studio/analytics', icon: <BarChart3 size={16} /> },
    { id: 'evaluations', label: 'Evaluations', path: '/studio/evaluations', icon: <CheckCircle2 size={16} /> },
    { id: 'system', label: 'System Status', path: '/studio/system', icon: <Cpu size={16} /> },
    { id: 'settings', label: 'Settings', path: '/studio/settings', icon: <Settings size={16} /> },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {/* 1. Studio Header */}
      <header className="h-14 border-b border-[var(--border-glass)] px-6 flex items-center justify-between bg-[var(--bg-surface)]/80 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
          >
            <ArrowLeft size={14} /> Back to Chat
          </button>
          <div className="h-4 w-px bg-[var(--border-glass)]" />
          <div className="flex items-center gap-2">
            <img src="/branding/logo.webp" alt="AyushLM" className="w-6 h-6 rounded-md object-contain" />
            <span className="font-semibold text-sm">AyushLM Studio</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-950/40 text-emerald-300 border border-emerald-800/50">
              Admin
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-[var(--text-secondary)] hidden sm:inline">
            Logged in as <strong className="text-[var(--text-primary)]">{user?.name || 'Ayush Raj'}</strong>
          </span>
          <Button size="sm" variant="ghost" onClick={logout} className="text-xs">
            <LogOut size={13} /> Log out
          </Button>
        </div>
      </header>

      {/* 2. Studio Body with Nav Sidebar */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Mobile Quick Tabs */}
        <div className="flex md:hidden overflow-x-auto gap-1.5 px-4 py-2 border-b border-[var(--border-glass)] bg-[var(--sidebar-bg)] shrink-0">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.path)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap ${
                  isActive
                    ? 'bg-[var(--bg-surface-hover)] text-[var(--text-primary)] border border-[var(--border-glass)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <nav className="w-60 shrink-0 border-r border-[var(--border-glass)] bg-[var(--sidebar-bg)] p-3 space-y-1 overflow-y-auto hidden md:block">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.path)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-[var(--bg-surface-hover)] text-[var(--text-primary)] border border-[var(--border-glass)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* 3. Main Workspace */}
        <main className="flex-1 min-w-0 overflow-y-auto p-6 md:p-8 max-w-7xl mx-auto w-full">
          {children}
        </main>
      </div>
    </div>
  );
};
