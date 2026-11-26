import React, { useState } from 'react';
import { Lock, ArrowLeft, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRouter } from '../../router/Router';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

export const LoginPage: React.FC = () => {
  const { login, authenticated } = useAuth();
  const { navigate } = useRouter();

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // If already authenticated, redirect to Studio
  if (authenticated) {
    navigate('/studio');
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;

    setIsLoading(true);
    setError(null);

    try {
      await login(password);
      navigate('/studio');
    } catch (err: any) {
      setError(err.message || 'Authentication failed. Please verify credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="app-canvas min-h-screen w-full flex items-center justify-center p-4 bg-[var(--bg-primary)]">
      <div className="w-full max-w-sm glass-card p-8 space-y-6 shadow-2xl relative border border-[var(--border-glass)]">
        {/* Back to Chat button */}
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors mb-2"
        >
          <ArrowLeft size={14} /> Back to Public Chat
        </button>

        {/* Branding */}
        <div className="flex flex-col items-center text-center space-y-2">
          <img src="/branding/logo.webp" alt="AyushLM" className="w-16 h-16 object-contain" />
          <h1 className="text-xl font-bold text-[var(--text-primary)] tracking-tight">
            AyushLM Studio
          </h1>
          <p className="text-xs text-[var(--text-muted)] max-w-xs">
            Single-owner administrative access for Ayush Raj (`ayushcmd`).
          </p>
        </div>

        {/* Security Alert */}
        <div className="p-3 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)] flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
          <ShieldCheck size={16} className="text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-[var(--text-primary)]">Single-Owner Architecture</p>
            <p className="text-[11px] text-[var(--text-muted)]">No public registration. Protected by edge PBKDF2 cryptography.</p>
          </div>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]" htmlFor="owner-username">Owner Username</label>
            <input
              id="owner-username" type="text"
              disabled
              value="ayushcmd (Ayush Raj)"
              className="w-full px-3 py-2 text-sm bg-[var(--bg-glass)] text-[var(--text-muted)] border border-[var(--border-glass)] rounded-xl cursor-not-allowed font-mono text-xs"
            />
          </div>

          <div className="space-y-1.5 relative">
            <label className="text-xs font-medium text-[var(--text-secondary)]" htmlFor="owner-password">Master Password</label>
            <div className="relative">
              <input
                id="owner-password" type={showPassword ? 'text' : 'password'}
                autoFocus
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter master password..."
                className="w-full px-3 py-2 pr-10 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-glass)] rounded-xl focus:outline-none focus:border-[var(--border-glass-hover)] transition-all placeholder:text-[var(--text-muted)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-950/40 border border-red-800/50 text-xs text-red-300">
              {error}
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isLoading}
            className="w-full shadow-lg"
          >
            <Lock size={15} /> Authenticate Session
          </Button>
        </form>

        <div className="text-center pt-2">
          <span className="text-[11px] text-[var(--text-muted)]">
            Sessions persist via secure HTTP-only cookies for 24 hours.
          </span>
        </div>
      </div>
    </div>
  );
};
