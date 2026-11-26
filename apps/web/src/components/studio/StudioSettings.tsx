import React from 'react';
import { Shield, Key, Clock, Database, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../ui/Card';

export const StudioSettings: React.FC = () => {
  const { user } = useAuth();

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Studio Administration Settings
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">
          Owner access control, cryptographic parameters, and platform policies.
        </p>
      </div>

      <div className="glass-card p-6 space-y-6">
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <User size={16} /> Administrative Identity
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Authorized Owner:</span>
              <p className="font-semibold text-[var(--text-primary)] mt-0.5">{user?.name || 'Ayush Raj'}</p>
            </div>
            <div className="p-3 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Owner Username:</span>
              <p className="font-mono text-emerald-400 mt-0.5">ayushcmd</p>
            </div>
          </div>
        </div>

        <div className="space-y-4 pt-4 border-t border-[var(--border-glass)]">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <Shield size={16} /> Edge Security Policies
          </h2>
          <div className="space-y-3 text-xs text-[var(--text-secondary)]">
            <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)]">
              <div>
                <p className="font-medium text-[var(--text-primary)]">Password Derivation Work Factor</p>
                <p className="text-[11px] text-[var(--text-muted)]">PBKDF2 HMAC-SHA-256 with 100,000 iterations & cryptographic salt</p>
              </div>
              <span className="font-mono text-emerald-400">100k rounds</span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)]">
              <div>
                <p className="font-medium text-[var(--text-primary)]">Session Expiration Duration</p>
                <p className="text-[11px] text-[var(--text-muted)]">HTTP-Only SameSite=Lax Secure cookie lifetime</p>
              </div>
              <span className="font-mono text-emerald-400">24 Hours (86,400s)</span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)]">
              <div>
                <p className="font-medium text-[var(--text-primary)]">Default API Key Rate Limit</p>
                <p className="text-[11px] text-[var(--text-muted)]">Sliding-window request threshold per minute</p>
              </div>
              <span className="font-mono text-emerald-400">60 RPM</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
