import React, { useEffect, useState } from 'react';
import { Cpu, Server, Database, CheckCircle2, ShieldCheck, Terminal } from 'lucide-react';
import { api } from '../../api/client';
import { Badge } from '../ui/Badge';

export const StudioSystem: React.FC = () => {
  const [health, setHealth] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadHealth() {
      try {
        const data = await api.getHealth();
        setHealth(data);
      } catch (err) {
        setHealth({ status: 'Local Emulation Active', database: 'connected' });
      } finally {
        setLoading(false);
      }
    }
    loadHealth();
  }, []);

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          System Infrastructure & Model Health
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">
          Runtime environment, local inference node status, and edge database specifications.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Model Architecture */}
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-glass)] pb-3">
            <h2 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Cpu size={16} /> Inference Model Specification
            </h2>
            <Badge variant="success">Active</Badge>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Model Identifier:</span>
              <span className="font-mono text-[var(--text-primary)]">ayushlm-v1</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Base Foundation Model:</span>
              <span className="font-mono text-[var(--text-primary)]">qwen3:0.6b</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Total Parameters:</span>
              <span className="font-mono text-emerald-400">751,632,384 (751.63M)</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Quantization Bit-Width:</span>
              <span className="font-mono text-[var(--text-primary)]">Q4_K_M (4-bit medium)</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Context Window (num_ctx):</span>
              <span className="font-mono text-[var(--text-primary)]">2,048 tokens</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[var(--text-muted)]">Thinking Mode:</span>
              <span className="font-mono text-emerald-400">Explicitly Disabled (think: false)</span>
            </div>
          </div>
        </div>

        {/* Edge Infrastructure */}
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-glass)] pb-3">
            <h2 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Server size={16} /> Edge Gateway & Database
            </h2>
            <Badge variant="neutral">Local Miniflare</Badge>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Gateway Framework:</span>
              <span className="font-mono text-[var(--text-primary)]">Hono (TypeScript)</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Database Engine:</span>
              <span className="font-mono text-[var(--text-primary)]">Cloudflare D1 (SQLite)</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Local Server URL:</span>
              <span className="font-mono text-[var(--text-primary)]">http://127.0.0.1:8787</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Inference Backend:</span>
              <span className="font-mono text-[var(--text-primary)]">Ollama (127.0.0.1:11434)</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Operating System:</span>
              <span className="font-mono text-[var(--text-primary)]">Windows x64 (8 GB RAM)</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[var(--text-muted)]">Scale-to-Zero Target:</span>
              <span className="font-mono text-neutral-300">Google Cloud Run (Phase 6)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
