import React, { useEffect, useState } from 'react';
import { BarChart3, Activity, Clock, ShieldAlert, RefreshCw } from 'lucide-react';
import { api } from '../../api/client';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

export const StudioAnalytics: React.FC = () => {
  const [overview, setOverview] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadTelemetry = async () => {
    setLoading(true);
    try {
      const [ov, lg] = await Promise.allSettled([
        api.getAnalyticsOverview(),
        api.getRequestLogs(50),
      ]);
      if (ov.status === 'fulfilled') setOverview(ov.value);
      if (lg.status === 'fulfilled') setLogs(lg.value);
    } catch (err) {
      console.error('Failed to load telemetry', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTelemetry();
  }, []);

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Telemetry & Request Analytics
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Non-sensitive operational request metrics logged for Developer API keys in Cloudflare D1.
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={loadTelemetry}>
          <RefreshCw size={13} /> Refresh
        </Button>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="glass-card p-5 space-y-1">
          <span className="text-xs text-[var(--text-secondary)]">Total Volume</span>
          <div className="text-2xl font-bold font-mono text-[var(--text-primary)]">
            {loading ? '...' : overview?.total_requests ?? 0}
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">Lifetime API requests</span>
        </div>

        <div className="glass-card p-5 space-y-1">
          <span className="text-xs text-[var(--text-secondary)]">24h Requests</span>
          <div className="text-2xl font-bold font-mono text-[var(--text-primary)]">
            {loading ? '...' : overview?.requests_24h ?? 0}
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">Rolling daily volume</span>
        </div>

        <div className="glass-card p-5 space-y-1">
          <span className="text-xs text-[var(--text-secondary)]">Mean Latency</span>
          <div className="text-2xl font-bold font-mono text-emerald-400">
            {loading ? '...' : `${overview?.avg_latency_ms ?? 0}ms`}
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">End-to-end response time</span>
        </div>

        <div className="glass-card p-5 space-y-1">
          <span className="text-xs text-[var(--text-secondary)]">Success Rate</span>
          <div className="text-2xl font-bold font-mono text-emerald-400">
            {loading ? '...' : `${overview?.success_rate ?? 100}%`}
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">HTTP 2xx ratio</span>
        </div>
      </div>

      {/* Request Logs Table */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Recent Edge Request Telemetry</h2>
        <div className="border border-[var(--border-glass)] rounded-2xl overflow-hidden bg-[var(--bg-surface)] shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-glass)] bg-[var(--bg-glass)] text-[var(--text-muted)] uppercase tracking-wider font-mono text-[11px]">
                <tr>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Path / Endpoint</th>
                  <th className="px-4 py-3">Caller Scope</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-glass)]">
                {logs.map((log, idx) => (
                  <tr key={log.id || idx} className="hover:bg-[var(--bg-surface-hover)] transition-colors">
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          log.status_code >= 200 && log.status_code < 300
                            ? 'success'
                            : log.status_code === 429
                            ? 'warning'
                            : 'error'
                        }
                      >
                        {log.status_code}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-[var(--text-primary)]">{log.path}</td>
                    <td className="px-4 py-3">
                      <span className="px-1.5 py-0.5 rounded bg-neutral-800 text-[10px] text-neutral-300 font-mono">
                        {log.scope || 'public'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[var(--text-muted)]">{log.duration_ms}ms</td>
                    <td className="px-4 py-3 text-right font-mono text-[var(--text-muted)] text-[11px]">
                      {log.created_at || 'Just now'}
                    </td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[var(--text-muted)]">
                      {loading
                        ? 'Loading telemetry logs...'
                        : 'No Developer API requests recorded yet. Requests made with an authenticated API key (e.g. from an external portfolio integration or developer client) will be logged here with latency and status codes.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
