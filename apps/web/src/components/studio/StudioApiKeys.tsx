import React, { useEffect, useState } from 'react';
import { KeyRound, Plus, Copy, Check, AlertTriangle, RefreshCw, XCircle } from 'lucide-react';
import { api } from '../../api/client';
import type { ApiKeyItem } from '../../types';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';

export const StudioApiKeys: React.FC = () => {
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Create Key Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [clientName, setClientName] = useState('');
  const [rateLimit, setRateLimit] = useState(60);
  const [scopes, setScopes] = useState<string[]>(['public:read']); // Defaults to public only!

  // Disclosed Key Modal (One-time only!)
  const [disclosedKey, setDisclosedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadKeys = async () => {
    setLoading(true);
    try {
      const data = await api.getApiKeys();
      setKeys(data);
    } catch (err) {
      console.error('Failed to load API keys', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadKeys();
  }, []);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) return;

    try {
      const res = await api.createApiKey({
        client_name: clientName.trim(),
        scopes,
        rate_limit: Number(rateLimit),
      });

      setIsCreateOpen(false);
      setClientName('');
      setScopes(['public:read']);
      setRateLimit(60);

      // Display full key once
      if (res.raw_key) {
        setDisclosedKey(res.raw_key);
      }
      await loadKeys();
    } catch (err: any) {
      alert(`Key creation failed: ${err.message}`);
    }
  };

  const handleRevoke = async (id: string) => {
    if (confirm('Revoke this API key immediately? Any applications using it will be blocked.')) {
      await api.revokeApiKey(id);
      await loadKeys();
    }
  };

  const handleRotate = async (id: string) => {
    if (confirm('Rotate this API key? The old key will be revoked immediately and a new secret issued.')) {
      const res = await api.rotateApiKey(id);
      if (res.new_raw_key) {
        setDisclosedKey(res.new_raw_key);
      }
      await loadKeys();
    }
  };

  const handleCopySecret = () => {
    if (!disclosedKey) return;
    navigator.clipboard.writeText(disclosedKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            API Key Lifecycle & Integrations
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Manage structured API keys for your personal portfolio, blog, or external applications.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setIsCreateOpen(true)}>
          <Plus size={15} /> Create API Key
        </Button>
      </div>

      {/* Keys Table */}
      <div className="border border-[var(--border-glass)] rounded-2xl overflow-hidden bg-[var(--bg-surface)] shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-glass)] bg-[var(--bg-glass)] text-[var(--text-muted)] uppercase tracking-wider font-mono text-[11px]">
              <tr>
                <th className="px-4 py-3">Client Application</th>
                <th className="px-4 py-3">Key Prefix</th>
                <th className="px-4 py-3">Scopes</th>
                <th className="px-4 py-3">Rate Limit</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-glass)]">
              {keys.map((k) => (
                <tr key={k.id} className="hover:bg-[var(--bg-surface-hover)] transition-colors">
                  <td className="px-4 py-3 font-medium text-[var(--text-primary)]">{k.client_name}</td>
                  <td className="px-4 py-3 font-mono text-neutral-300">{k.key_prefix}••••••••</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {k.scopes.map((s) => (
                        <span key={s} className="px-1.5 py-0.5 rounded bg-neutral-800 text-[10px] text-neutral-300 font-mono">
                          {s}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[var(--text-muted)]">{k.rate_limit} req/min</td>
                  <td className="px-4 py-3">
                    <Badge variant={k.is_active ? 'success' : 'error'}>
                      {k.is_active ? 'Active' : 'Revoked'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right space-x-1">
                    {k.is_active && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleRotate(k.id)}
                          className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          title="Rotate Key"
                        >
                          <RefreshCw size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRevoke(k.id)}
                          className="p-1 rounded text-[var(--text-muted)] hover:text-red-400"
                          title="Revoke Key"
                        >
                          <XCircle size={13} />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {keys.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[var(--text-muted)]">
                    {loading ? 'Loading API keys...' : 'No API keys created yet.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Key Modal */}
      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Create New API Key" maxWidth="md">
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <Input
            label="Client Application Name"
            required
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            placeholder="e.g. Portfolio Website (ayushraj.com)"
          />

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">Rate Limit (Requests / Minute)</label>
            <input
              type="number"
              min={1}
              max={600}
              value={rateLimit}
              onChange={(e) => setRateLimit(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-glass)] rounded-xl focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-[var(--text-secondary)]">Authorization Scopes</label>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={scopes.includes('public:read')}
                  onChange={(e) => {
                    if (e.target.checked) setScopes([...scopes, 'public:read']);
                    else setScopes(scopes.filter((s) => s !== 'public:read'));
                  }}
                  className="rounded accent-neutral-400"
                />
                <span>
                  <strong>public:read</strong> — Read verified public knowledge records (Recommended)
                </span>
              </label>

              <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={scopes.includes('private:read')}
                  onChange={(e) => {
                    if (e.target.checked) setScopes([...scopes, 'private:read']);
                    else setScopes(scopes.filter((s) => s !== 'private:read'));
                  }}
                  className="rounded accent-neutral-400"
                />
                <span>
                  <strong>private:read</strong> — Authorize access to private personal knowledge
                </span>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Generate Key
            </Button>
          </div>
        </form>
      </Modal>

      {/* One-Time Disclosed Key Modal */}
      <Modal
        isOpen={Boolean(disclosedKey)}
        onClose={() => setDisclosedKey(null)}
        title="API Key Generated Successfully"
        maxWidth="md"
      >
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-800/50 flex items-start gap-2.5 text-xs text-amber-200">
            <AlertTriangle size={18} className="shrink-0 mt-0.5 text-amber-400" />
            <div>
              <p className="font-semibold">Save this secret key immediately.</p>
              <p className="text-[11px] mt-0.5 text-amber-300">
                For security reasons, this raw token cannot be shown again. If you lose it, you will need to rotate the key.
              </p>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-mono text-[var(--text-muted)]">Your API Secret Token</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={disclosedKey || ''}
                className="w-full px-3 py-2 text-xs font-mono bg-black/60 text-emerald-300 border border-[var(--border-glass)] rounded-xl select-all"
              />
              <Button size="sm" variant="secondary" onClick={handleCopySecret}>
                {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
              </Button>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button variant="primary" onClick={() => setDisclosedKey(null)}>
              I Have Saved My Key Safely
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
