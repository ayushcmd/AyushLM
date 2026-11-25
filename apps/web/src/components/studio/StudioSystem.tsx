import React, { useEffect, useState } from 'react';
import {
  Cpu,
  Server,
  ShieldAlert,
  ShieldCheck,
  Activity,
  Cloud,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../../api/client';
import type { InferenceDashboardData, RoutingMode } from '../../types';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

export const StudioSystem: React.FC = () => {
  const [health, setHealth] = useState<any>(null);
  const [inferenceData, setInferenceData] = useState<InferenceDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Editable Owner Settings State
  const [routingMode, setRoutingMode] = useState<RoutingMode>('auto');
  const [fallbackEnabled, setFallbackEnabled] = useState(true);
  const [groqEnabled, setGroqEnabled] = useState(true);
  const [allowPublicExternal, setAllowPublicExternal] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [hData, infData] = await Promise.all([
        api.getHealth().catch(() => ({ status: 'Local Gateway Active' })),
        api.getInferenceStatus(),
      ]);
      setHealth(hData);
      setInferenceData(infData);
      setRoutingMode(infData.settings.routing_mode);
      setFallbackEnabled(infData.settings.fallback_enabled);
      setGroqEnabled(infData.settings.groq_enabled);
      setAllowPublicExternal(infData.settings.allow_public_knowledge_external);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load inference controls.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveSettings = async () => {
    setSaving(true);
    setSaveMessage(null);
    setErrorMsg(null);
    try {
      await api.updateInferenceSettings({
        routing_mode: routingMode,
        fallback_enabled: fallbackEnabled,
        groq_enabled: groqEnabled,
        allow_public_knowledge_external: allowPublicExternal,
      });
      await loadAll();
      setSaveMessage('Inference routing and privacy settings saved.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update inference settings.');
    } finally {
      setSaving(false);
    }
  };

  const groqConfigured = inferenceData?.settings.groq_configured ?? false;
  const groqLimits = inferenceData?.settings.groq_limits || { rpm: 30, rpd: 1000, tpm: 8000, tpd: 200000 };
  const groqUsage = inferenceData?.usage.groqDayUsage;
  const telemetry = inferenceData?.usage.telemetrySummary;

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            System Infrastructure &amp; Multi-Provider Inference
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Runtime routing policy, provider health, privacy boundaries, and quota monitoring.
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={loadAll} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh Status
        </Button>
      </div>

      {saveMessage && (
        <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-800/50 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 size={14} />
          <span>{saveMessage}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-950/40 border border-red-800/50 text-red-300 text-xs flex items-center gap-2">
          <ShieldAlert size={14} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Owner Multi-Provider Routing & Privacy Control Panel */}
      <div className="glass-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-glass)] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Cloud size={16} /> Inference Routing &amp; External Privacy Policy
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Private personal data is locked strictly to local self-hosted inference.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={groqConfigured ? 'success' : 'warning'}>
              Groq Key: {groqConfigured ? 'Configured' : 'Not Configured'}
            </Badge>
            <Badge variant="success">
              Private Data: Local Only
            </Badge>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
          <div className="space-y-2">
            <label htmlFor="routing-mode-select" className="block font-medium text-[var(--text-primary)]">
              Active Routing Strategy
            </label>
            <select
              id="routing-mode-select"
              value={routingMode}
              onChange={(e) => setRoutingMode(e.target.value as RoutingMode)}
              className="w-full rounded-xl bg-[var(--bg-primary)] border border-[var(--border-glass)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-neutral-400"
            >
              <option value="auto">Auto (Verified Fast-Path + Privacy-Safe Hybrid)</option>
              <option value="prefer_qwen">Prefer Local Qwen3 (ayushlm-v1)</option>
              <option value="prefer_groq">Prefer Groq GPT-OSS (General / Approved Public)</option>
              <option value="local_only">Local-Only Strict Mode (No External API Calls)</option>
            </select>
            <p className="text-[11px] text-[var(--text-muted)]">
              Auto handles assistant identity, verified facts, and projects deterministically (&lt;25ms), keeps private/unapproved personal RAG on local Qwen3, and routes general chat cleanly.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={fallbackEnabled}
                onChange={(e) => setFallbackEnabled(e.target.checked)}
                className="mt-0.5 rounded border-neutral-600 bg-neutral-900"
              />
              <div>
                <span className="font-medium text-[var(--text-primary)] block">
                  Enable Automatic Single-Hop Fallback
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Switches between primary and eligible backup provider before first token arrives on errors, timeouts, or 429 limits.
                </span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={groqEnabled}
                onChange={(e) => setGroqEnabled(e.target.checked)}
                className="mt-0.5 rounded border-neutral-600 bg-neutral-900"
              />
              <div>
                <span className="font-medium text-[var(--text-primary)] block">
                  Enable Groq Remote Provider ({inferenceData?.settings.groq_model || 'openai/gpt-oss-20b'})
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Uses encrypted env binding in <code className="text-neutral-300">apps/gateway/.dev.vars</code> (never exposed to browser).
                </span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer p-2.5 rounded-xl bg-amber-950/20 border border-amber-800/40">
              <input
                type="checkbox"
                checked={allowPublicExternal}
                onChange={(e) => setAllowPublicExternal(e.target.checked)}
                className="mt-0.5 rounded border-amber-600 bg-neutral-900"
              />
              <div>
                <span className="font-medium text-amber-300 block">
                  Allow Public Knowledge Excerpts on Groq (Explicit Opt-In)
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Disabled by default. Verify your Groq Console Data Controls / ZDR settings before sending public portfolio excerpts externally. Private records remain permanently blocked.
                </span>
              </div>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-glass)]">
          <div className="text-[11px] text-[var(--text-muted)]">
            {inferenceData?.settings.local_dev_vars_hint ||
              'Set GROQ_API_KEY in apps/gateway/.dev.vars to activate live remote Groq inference.'}
          </div>
          <Button size="sm" variant="primary" onClick={handleSaveSettings} disabled={saving || loading}>
            {saving ? 'Saving...' : 'Save Inference Settings'}
          </Button>
        </div>
      </div>

      {/* Live Quota & Telemetry Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card p-4 space-y-1">
          <span className="text-[11px] text-[var(--text-muted)]">Groq Daily Requests</span>
          <div className="text-lg font-bold font-mono text-[var(--text-primary)]">
            {groqUsage ? `${groqUsage.requests} / ${Math.floor(groqLimits.rpd * 0.9)}` : '0 / 900'}
          </div>
          <span className="text-[10px] text-[var(--text-muted)]">10% safety headroom</span>
        </div>

        <div className="glass-card p-4 space-y-1">
          <span className="text-[11px] text-[var(--text-muted)]">Groq Daily Tokens</span>
          <div className="text-lg font-bold font-mono text-[var(--text-primary)]">
            {groqUsage ? `${groqUsage.totalTokens.toLocaleString()}` : '0'}
          </div>
          <span className="text-[10px] text-[var(--text-muted)]">
            Safe cap: {Math.floor(groqLimits.tpd * 0.9).toLocaleString()} / day
          </span>
        </div>

        <div className="glass-card p-4 space-y-1">
          <span className="text-[11px] text-[var(--text-muted)]">Deterministic Bypass</span>
          <div className="text-lg font-bold font-mono text-emerald-400">
            {telemetry ? `${telemetry.deterministicBypassPct}%` : '0%'}
          </div>
          <span className="text-[10px] text-[var(--text-muted)]">Zero LLM cost &amp; latency &lt;25ms</span>
        </div>

        <div className="glass-card p-4 space-y-1">
          <span className="text-[11px] text-[var(--text-muted)]">Fallbacks / Total Req</span>
          <div className="text-lg font-bold font-mono text-[var(--text-primary)]">
            {telemetry ? `${telemetry.fallbackCount} / ${telemetry.totalRequests}` : '0 / 0'}
          </div>
          <span className="text-[10px] text-[var(--text-muted)]">
            Mean latency: {telemetry ? `${telemetry.meanLatencyMs}ms` : '—'}
          </span>
        </div>
      </div>

      {/* Registered Capabilities & Infrastructure Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {(inferenceData?.providers || []).map((p) => (
          <div key={p.providerId} className="glass-card p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-glass)] pb-3">
              <h2 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <Activity size={16} /> {p.displayName}
              </h2>
              <Badge
                variant={
                  p.healthStatus === 'healthy'
                    ? 'success'
                    : p.healthStatus === 'degraded'
                      ? 'warning'
                      : 'neutral'
                }
              >
                {p.healthStatus}
              </Badge>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
                <span className="text-[var(--text-muted)]">Privacy Class:</span>
                <span className="font-mono text-[var(--text-primary)]">
                  {p.privacyClassification || p.privacyClass || (p.executionMode === 'remote' ? 'external_restricted' : 'self_hosted_local')}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
                <span className="text-[var(--text-muted)]">Default Model:</span>
                <span className="font-mono text-[var(--text-primary)]">{p.defaultModel}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
                <span className="text-[var(--text-muted)]">Capabilities:</span>
                <span className="font-mono text-emerald-400">
                  {(p.capabilities || ['text_generation']).join(', ')}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-[var(--text-muted)]">Available Models:</span>
                <span className="font-mono text-[var(--text-secondary)] truncate max-w-[230px]">
                  {(p.modelIds || p.availableModels || [p.defaultModel]).filter(Boolean).join(', ')}
                </span>
              </div>
            </div>
          </div>
        ))}

        {/* Local Model & Edge Gateway Hardware Specification */}
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-glass)] pb-3">
            <h2 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Cpu size={16} /> Local Model Specification
            </h2>
            <Badge variant="success">Self-Hosted</Badge>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Router Model ID:</span>
              <span className="font-mono text-[var(--text-primary)]">ayushlm-v1</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Foundation Model:</span>
              <span className="font-mono text-[var(--text-primary)]">qwen3:0.6b (Q4_K_M, 751.63M)</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Context / Think Flag:</span>
              <span className="font-mono text-emerald-400">2,048 tokens • think: false</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[var(--text-muted)]">Private Data Guarantee:</span>
              <span className="font-mono text-emerald-400 flex items-center gap-1">
                <ShieldCheck size={12} /> Strictly Local Only
              </span>
            </div>
          </div>
        </div>

        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-glass)] pb-3">
            <h2 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Server size={16} /> Edge Gateway &amp; Storage
            </h2>
            <Badge variant="neutral">{health?.status ? 'Online' : 'Local Dev'}</Badge>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Gateway / DB:</span>
              <span className="font-mono text-[var(--text-primary)]">Hono + Cloudflare D1 (SQLite)</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Quota Counters Table:</span>
              <span className="font-mono text-[var(--text-primary)]">provider_usage_counters</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Telemetry Table:</span>
              <span className="font-mono text-[var(--text-primary)]">inference_telemetry_events</span>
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
