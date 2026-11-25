import React, { useEffect, useState } from 'react';
import { Database, KeyRound, Server, Activity, ArrowRight, ShieldCheck } from 'lucide-react';
import { api } from '../../api/client';
import { useRouter } from '../../router/Router';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';

export const StudioOverview: React.FC = () => {
  const { navigate } = useRouter();
  const [stats, setStats] = useState<{
    totalRecords: number;
    publicRecords: number;
    privateRecords: number;
    activeKeys: number;
    totalRequests: number;
    avgLatency: number;
    inferenceStatus: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadOverview() {
      try {
        const [records, keys, telemetry, health] = await Promise.allSettled([
          api.getKnowledge(),
          api.getApiKeys(),
          api.getAnalyticsOverview(),
          api.getHealth(),
        ]);

        const recList = records.status === 'fulfilled' ? records.value : [];
        const keyList = keys.status === 'fulfilled' ? keys.value : [];
        const telem = telemetry.status === 'fulfilled' ? telemetry.value : null;
        const hlth = health.status === 'fulfilled' ? health.value : null;

        const pubCount = recList.filter((r) => r.access_level === 'public').length;
        const privCount = recList.filter((r) => r.access_level === 'private').length;
        const activeKeyCount = keyList.filter((k) => k.is_active).length;

        setStats({
          totalRecords: recList.length,
          publicRecords: pubCount,
          privateRecords: privCount,
          activeKeys: activeKeyCount,
          totalRequests: telem?.total_requests || 0,
          avgLatency: telem?.avg_latency_ms || 0,
          inferenceStatus: hlth?.status || 'Active (Local)',
        });
      } catch (err) {
        console.error('Failed to load overview data', err);
      } finally {
        setLoading(false);
      }
    }
    loadOverview();
  }, []);

  return (
    <div className="space-y-8 animate-in fade-in duration-150">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          AyushLM Studio Overview
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          Operational telemetry, knowledge inventory, and developer controls for Ayush Raj's personal AI platform.
        </p>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Knowledge Records</span>
            <Database size={16} className="text-neutral-400" />
          </div>
          <div className="text-2xl font-bold font-mono">
            {loading ? '...' : stats?.totalRecords ?? 0}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-2">
            <span className="text-emerald-400">{stats?.publicRecords ?? 0} Public</span>
            <span>•</span>
            <span className="text-neutral-400">{stats?.privateRecords ?? 0} Private</span>
          </div>
        </div>

        <div className="glass-card p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Active API Keys</span>
            <KeyRound size={16} className="text-neutral-400" />
          </div>
          <div className="text-2xl font-bold font-mono">
            {loading ? '...' : stats?.activeKeys ?? 0}
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            Scoped machine integrations
          </div>
        </div>

        <div className="glass-card p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Logged Requests</span>
            <Activity size={16} className="text-neutral-400" />
          </div>
          <div className="text-2xl font-bold font-mono">
            {loading ? '...' : stats?.totalRequests ?? 0}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] font-mono">
            Avg Latency: {loading ? '...' : `${stats?.avgLatency ?? 0}ms`}
          </div>
        </div>

        <div className="glass-card p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>System Health</span>
            <Server size={16} className="text-neutral-400" />
          </div>
          <div className="text-base font-semibold flex items-center gap-2 text-emerald-400 pt-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            {loading ? 'Checking...' : stats?.inferenceStatus}
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            Cloudflare D1 &amp; Groq Cloud connected
          </div>
        </div>
      </div>

      {/* Quick Access Panels */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass-card p-6 space-y-4">
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Personal Knowledge Management
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              View, edit, tag, and synchronize personal knowledge records across your educational, career, and research documents.
            </p>
          </div>
          <div className="flex gap-3">
            <Button size="sm" variant="secondary" onClick={() => navigate('/studio/knowledge')}>
              Explore Records <ArrowRight size={13} />
            </Button>
            <Button size="sm" variant="ghost" onClick={() => navigate('/studio/datasets')}>
              View Datasets
            </Button>
          </div>
        </div>

        <div className="glass-card p-6 space-y-4">
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Developer Integrations & API Keys
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Generate structured API keys for your personal portfolio, blog, or external developer workflows with custom rate limits.
            </p>
          </div>
          <div className="flex gap-3">
            <Button size="sm" variant="secondary" onClick={() => navigate('/studio/api-keys')}>
              Manage Keys <ArrowRight size={13} />
            </Button>
            <Button size="sm" variant="ghost" onClick={() => navigate('/studio/playground')}>
              Open Playground
            </Button>
            <Button size="sm" variant="ghost" onClick={() => navigate('/studio/system')}>
              System Status
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
