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
  AudioLines,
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
  const [geminiEnabled, setGeminiEnabled] = useState(true);
  const [geminiAllowPublic, setGeminiAllowPublic] = useState(false);
  const [workersAiEnabled, setWorkersAiEnabled] = useState(true);
  const [workersAiAllowPublic, setWorkersAiAllowPublic] = useState(false);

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
      setGeminiEnabled(infData.settings.gemini_enabled ?? true);
      setGeminiAllowPublic(infData.settings.gemini_allow_public_knowledge ?? false);
      setWorkersAiEnabled(infData.settings.workers_ai_enabled ?? true);
      setWorkersAiAllowPublic(infData.settings.workers_ai_allow_public_knowledge ?? false);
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
        gemini_enabled: geminiEnabled,
        gemini_allow_public_knowledge: geminiAllowPublic,
        workers_ai_enabled: workersAiEnabled,
        workers_ai_allow_public_knowledge: workersAiAllowPublic,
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
  const ollamaEnabled = inferenceData?.settings.ollama_enabled ?? false;
  const groqLimits = inferenceData?.settings.groq_limits || { rpm: 30, rpd: 1000, tpm: 8000, tpd: 200000 };
  const groqUsage = inferenceData?.usage.groqDayUsage;
  const telemetry = inferenceData?.usage.telemetrySummary;
  const workersAiProvider = inferenceData?.providers.find((p) => p.providerId === 'workers_ai');
  const workersAiLimit = inferenceData?.settings.workers_ai_daily_neuron_limit || 10000;
  const workersAiSafeCap = Math.floor(workersAiLimit * 0.9);
  const workersAiNeurons = workersAiProvider?.day_usage?.neuronsUsed ?? 0;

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
              Private records stay within the authorized local knowledge boundary. Groq public excerpts require explicit opt-in.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={groqConfigured ? 'success' : 'warning'}>
              Groq Key: {groqConfigured ? 'Configured' : 'Not Configured'}
            </Badge>
            <Badge variant="success">
              Private Data: Never External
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
              <option value="auto">Auto (3-Provider Hybrid: Gemini 3.8 Flash + Groq 120B + GLM 4.7 Flash)</option>
              <option value="prefer_gemini">Prefer Gemini 3.8 Flash (General Intelligence &amp; Fallback Chain)</option>
              <option value="prefer_groq">Prefer Groq GPT-OSS 120B (Personal Knowledge &amp; Reasoning)</option>
              <option value="groq_only">Groq-Only Cloud Production (GPT-OSS 120B)</option>
              {ollamaEnabled && <option value="prefer_qwen">Prefer Local Qwen3 (Legacy Dev)</option>}
              {ollamaEnabled && <option value="local_only">Local-Only Strict Mode (Legacy Dev)</option>}
            </select>
            <p className="text-[11px] text-[var(--text-muted)]">
              General conversation routes to Gemini 3.8 Flash; personal synthesis and recruiter analysis route to Groq GPT-OSS 120B; Cloudflare Workers AI GLM 4.7 Flash serves as independent fallback within free-tier quotas.
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={fallbackEnabled}
                onChange={(e) => setFallbackEnabled(e.target.checked)}
                className="mt-0.5 rounded border-neutral-600 bg-neutral-900"
              />
              <div>
                <span className="font-medium text-[var(--text-primary)] block">
                  Enable Bounded Automatic Fallback
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Switches eligible providers on 429/500/503/timeout before visible streaming begins.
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
                  Enable Groq ({inferenceData?.settings.groq_model || 'openai/gpt-oss-120b'})
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Uses encrypted env binding via Wrangler Secrets (production) or <code className="text-neutral-300">.dev.vars</code> (local).
                </span>
              </div>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex items-start gap-2 cursor-pointer p-2 rounded-lg border border-[var(--border-glass)]">
                <input
                  type="checkbox"
                  checked={geminiEnabled}
                  onChange={(e) => setGeminiEnabled(e.target.checked)}
                  className="mt-0.5 rounded border-neutral-600 bg-neutral-900"
                />
                <div>
                  <span className="font-medium text-[var(--text-primary)] block">
                    Gemini ({inferenceData?.settings.gemini_model || 'gemini-3.8-flash'})
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">General conversation &amp; reasoning</span>
                </div>
              </label>

              <label className="flex items-start gap-2 cursor-pointer p-2 rounded-lg border border-[var(--border-glass)]">
                <input
                  type="checkbox"
                  checked={workersAiEnabled}
                  onChange={(e) => setWorkersAiEnabled(e.target.checked)}
                  className="mt-0.5 rounded border-neutral-600 bg-neutral-900"
                />
                <div>
                  <span className="font-medium text-[var(--text-primary)] block">
                    Workers AI ({inferenceData?.settings.workers_ai_model || '@cf/zai-org/glm-4.7-flash'})
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">Native env.AI independent fallback</span>
                </div>
              </label>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer p-2.5 rounded-xl bg-amber-950/20 border border-amber-800/40">
              <input
                type="checkbox"
                checked={allowPublicExternal}
                onChange={(e) => setAllowPublicExternal(e.target.checked)}
                className="mt-0.5 rounded border-amber-600 bg-neutral-900"
              />
              <div>
                <span className="font-medium text-amber-300 block">
                  Allow Public Knowledge Excerpts on Groq (Owner Approved)
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Private records remain permanently blocked from all external providers.
                </span>
              </div>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex items-start gap-2 cursor-pointer p-2 rounded-lg bg-amber-950/15 border border-amber-800/30">
                <input
                  type="checkbox"
                  checked={geminiAllowPublic}
                  onChange={(e) => setGeminiAllowPublic(e.target.checked)}
                  className="mt-0.5 rounded border-amber-600 bg-neutral-900"
                />
                <span className="text-[10px] text-[var(--text-secondary)]">
                  Gemini Public Excerpts (Off by default)
                </span>
              </label>

              <label className="flex items-start gap-2 cursor-pointer p-2 rounded-lg bg-amber-950/15 border border-amber-800/30">
                <input
                  type="checkbox"
                  checked={workersAiAllowPublic}
                  onChange={(e) => setWorkersAiAllowPublic(e.target.checked)}
                  className="mt-0.5 rounded border-amber-600 bg-neutral-900"
                />
                <span className="text-[10px] text-[var(--text-secondary)]">
                  Workers AI Public Excerpts (Off by default)
                </span>
              </label>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-glass)]">
          <div className="text-[11px] text-[var(--text-muted)]">
            {inferenceData?.settings.local_dev_vars_hint ||
              'Set GROQ_API_KEY and GEMINI_API_KEY in apps/gateway/.dev.vars; Workers AI binds natively via env.AI.'}
          </div>
          <Button size="sm" variant="primary" onClick={handleSaveSettings} disabled={saving || loading}>
            {saving ? 'Saving...' : 'Save Inference Settings'}
          </Button>
        </div>
      </div>

      {/* Live Quota & Telemetry Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card p-4 space-y-1">
          <span className="text-[11px] text-[var(--text-muted)]">Groq Daily Reqs / Tokens</span>
          <div className="text-lg font-bold font-mono text-[var(--text-primary)]">
            {groqUsage ? `${groqUsage.requests} / ${Math.floor(groqLimits.rpd * 0.9)}` : '0 / 900'}
          </div>
          <span className="text-[10px] text-[var(--text-muted)]">
            {groqUsage ? `${groqUsage.totalTokens.toLocaleString()} tokens used (10% headroom)` : '10% safety headroom'}
          </span>
        </div>

        <div className="glass-card p-4 space-y-1">
          <span className="text-[11px] text-[var(--text-muted)]">Workers AI Neurons Today</span>
          <div className="text-lg font-bold font-mono text-[var(--text-primary)]">
            {workersAiNeurons.toFixed(1)} / {workersAiSafeCap.toLocaleString()}
          </div>
          <span className="text-[10px] text-[var(--text-muted)]">
            Free limit {workersAiLimit.toLocaleString()} neurons/day (UTC 00:00 reset)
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
              <p className="text-[var(--text-secondary)]">
                {p.configured === undefined ? '' : p.configured ? 'Configured · ' : 'Unconfigured · '}
                {p.eligibility_reason && <span>{p.eligibility_reason.replaceAll('_', ' ')} · </span>}
                {p.last_error_category && <span>Recent error {p.last_error_category} · </span>}
                {p.enabled ? 'Enabled' : 'Disabled'} ·{' '}
                {p.public_knowledge_allowed ? 'Public knowledge approved' : 'General conversation only (public KB locked)'}
              </p>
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
                <span className="text-[var(--text-muted)]">Observed Latency:</span>
                <span className="font-mono text-[var(--text-primary)]">
                  {p.last_latency_ms != null ? `${p.last_latency_ms} ms` : 'Awaiting call'}
                </span>
              </div>
              {p.remaining_capacity && (
                <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
                  <span className="text-[var(--text-muted)]">Remaining Safe Capacity:</span>
                  <span className="font-mono text-emerald-400">
                    {p.remaining_capacity.neurons !== null
                      ? `${p.remaining_capacity.neurons} neurons`
                      : `${p.remaining_capacity.requests ?? '—'} req / ${p.remaining_capacity.tokens?.toLocaleString() ?? '—'} tok`}
                  </span>
                </div>
              )}
              <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
                <span className="text-[var(--text-muted)]">Capabilities:</span>
                <span className="font-mono text-emerald-400">
                  {(p.capabilities || ['text_generation']).join(', ')}
                </span>
              </div>
              {p.rateLimits && <p className="text-[var(--text-secondary)]">
                Request ceilings {p.rateLimits.rpm}/minute · {p.rateLimits.rpd}/day (10% safety margin)
              </p>}
              {(inferenceData?.usage.byProvider || []).filter(row => row.provider_id === p.providerId).map(row => (
                <p key={row.foundation_model} className="text-[var(--text-secondary)]">
                  {row.requests} calls · {row.total_tokens} tokens · {row.fallbacks} fallbacks · {row.avg_latency_ms} ms mean
                </p>
              ))}
              {p.day_usage && <p className="text-[var(--text-secondary)]">
                {p.day_usage.requests} requests · {p.day_usage.totalTokens} accounted tokens · {p.day_usage.dayKey}
              </p>}
              {p.day_usage === null && <p className="text-[var(--text-muted)]">Daily usage unavailable</p>}
              {p.last_success_at && <p className="text-[var(--text-muted)]">Last live success {new Date(p.last_success_at).toLocaleString()}</p>}
              {p.availability_checked === false && <p className="text-[var(--text-muted)]">Live availability unverified</p>}
              <div className="flex justify-between py-1">
                <span className="text-[var(--text-muted)]">Available Models:</span>
                <span className="font-mono text-[var(--text-secondary)] truncate max-w-[230px]">
                  {(p.modelIds || p.availableModels || [p.defaultModel]).filter(Boolean).join(', ')}
                </span>
              </div>
            </div>
          </div>
        ))}

        {/* Cloud Inference & Edge Gateway Specification */}
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-glass)] pb-3">
            <h2 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Cpu size={16} /> Unified Inference Specification
            </h2>
            <Badge variant="success">3-Provider Free Tier</Badge>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Router Model ID:</span>
              <span className="font-mono text-[var(--text-primary)]">ayushlm-v1</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">General / Personal / Fallback:</span>
              <span className="font-mono text-[var(--text-primary)] text-right">
                {inferenceData?.settings.gemini_model || 'gemini-3.8-flash'} · {inferenceData?.settings.groq_model || 'openai/gpt-oss-120b'} · {inferenceData?.settings.workers_ai_model || '@cf/zai-org/glm-4.7-flash'}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Infrastructure Cost Target:</span>
              <span className="font-mono text-emerald-400">₹0/mo free-tier with atomic D1 headroom</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[var(--text-muted)]">Private Data Guarantee:</span>
              <span className="font-mono text-emerald-400 flex items-center gap-1">
                <ShieldCheck size={12} /> Authorized local knowledge boundary
              </span>
            </div>
          </div>
        </div>

        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-glass)] pb-3">
            <h2 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Server size={16} /> Edge Gateway &amp; Storage
            </h2>
            <Badge variant="neutral">{health?.status ? 'Online' : 'Cloudflare'}</Badge>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Gateway / DB:</span>
              <span className="font-mono text-[var(--text-primary)]">Hono + Cloudflare D1 (Free Tier)</span>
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
              <span className="text-[var(--text-muted)]">Production Hosting:</span>
              <span className="font-mono text-neutral-300">Cloudflare Pages + Workers Free</span>
            </div>
          </div>
        </div>

        {/* Minimal AyushLM Live Voice Diagnostics */}
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-glass)] pb-3">
            <h2 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <AudioLines size={16} /> AyushLM Live Voice
            </h2>
            <Badge variant={inferenceData?.voice?.enabled ? 'success' : 'neutral'}>
              {inferenceData?.voice?.enabled ? 'Enabled' : 'Disabled'}
            </Badge>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Configured Model:</span>
              <span className="font-mono text-[var(--text-primary)]">
                {inferenceData?.voice?.model || 'gemini-3.8-live'}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Configured Eligibility:</span>
              <span className="font-mono text-[var(--text-primary)]">
                {inferenceData?.voice?.eligible
                  ? 'Eligible (Live Free Tier Verified)'
                  : inferenceData?.voice?.eligibility_reason || 'Unverified'}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Observed Connectivity:</span>
              <span className="font-mono text-[var(--text-primary)]">
                {inferenceData?.voice?.availability_checked ? 'Verified Live Session' : 'Unverified (No Session Yet)'}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Effective Ceilings (10% Headroom):</span>
              <span className="font-mono text-[var(--text-primary)]">
                {inferenceData?.voice?.effective_limits
                  ? `${inferenceData.voice.effective_limits.rpm} RPM • ${inferenceData.voice.effective_limits.rpd} RPD • ${inferenceData.voice.effective_limits.tpm.toLocaleString()} TPM • ${inferenceData.voice.effective_limits.tpd.toLocaleString()} TPD`
                  : '5 RPM • 90 RPD • 45,000 TPM • 90,000 TPD'}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Public Knowledge Voice:</span>
              <span className={`font-mono ${inferenceData?.voice?.public_knowledge_allowed ? 'text-emerald-400' : 'text-[var(--text-secondary)]'}`}>
                {inferenceData?.voice?.public_knowledge_allowed ? 'Authorized (Public Only)' : 'Locked Off'}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Session Limits:</span>
              <span className="font-mono text-[var(--text-primary)]">
                {inferenceData?.voice?.max_session_seconds ?? 300}s max • {inferenceData?.voice?.idle_timeout_seconds ?? 30}s idle • {inferenceData?.voice?.max_concurrent_per_visitor ?? 1} concurrent
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border-glass)]">
              <span className="text-[var(--text-muted)]">Accounted Usage Today:</span>
              <span className="font-mono text-[var(--text-primary)]">
                {inferenceData?.voice?.day_usage
                  ? `${inferenceData.voice.day_usage.requests} sessions • ${inferenceData.voice.day_usage.totalTokens} tokens`
                  : '0 sessions (unavailable)'}
              </span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[var(--text-muted)]">Recent Error Category:</span>
              <span className="font-mono text-[var(--text-secondary)]">
                {inferenceData?.voice?.last_error_category || 'None'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
