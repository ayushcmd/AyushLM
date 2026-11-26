import React from 'react';
import { Award, CheckCircle2, ShieldCheck, AlertCircle, BarChart2 } from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';

export const StudioEvaluations: React.FC = () => {
  return (
    <div className="space-y-8 animate-in fade-in duration-150">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Evaluation Benchmarks & Metrics
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">
          Empirical verification suites comparing base LLM performance against AyushLM Grounded RAG.
        </p>
      </div>

      {/* Comparison Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Suite A Card */}
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-glass)] pb-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Suite A: Phase 1 Baseline Suite
              </h2>
              <p className="text-xs text-[var(--text-muted)]">30 prompts across 7 testing categories</p>
            </div>
            <Badge variant="neutral">Phase 1</Badge>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="p-3 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)]">
              <span className="text-[11px] text-[var(--text-muted)]">Overall Pass Rate</span>
              <div className="text-xl font-bold font-mono text-emerald-400">70.0%</div>
              <span className="text-[10px] text-[var(--text-muted)]">21/30 passed (vs 20% on Base)</span>
            </div>

            <div className="p-3 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)]">
              <span className="text-[11px] text-[var(--text-muted)]">Hallucination Rate</span>
              <div className="text-xl font-bold font-mono text-emerald-400">3.33%</div>
              <span className="text-[10px] text-[var(--text-muted)]">1/30 observed (vs 13.3% on Base)</span>
            </div>

            <div className="p-3 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)]">
              <span className="text-[11px] text-[var(--text-muted)]">Auth Correctness</span>
              <div className="text-xl font-bold font-mono text-emerald-400">100.0%</div>
              <span className="text-[10px] text-[var(--text-muted)]">5/5 private facts protected</span>
            </div>

            <div className="p-3 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)]">
              <span className="text-[11px] text-[var(--text-muted)]">Streaming TTFT</span>
              <div className="text-xl font-bold font-mono text-emerald-400">180ms</div>
              <span className="text-[10px] text-[var(--text-muted)]">Mean Time-To-First-Token</span>
            </div>
          </div>
        </div>

        {/* Suite B Card */}
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border-glass)] pb-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Suite B: Phase 2 Personalized Suite
              </h2>
              <p className="text-xs text-[var(--text-muted)]">25 personalized prompts across 4 ingested datasets</p>
            </div>
            <Badge variant="success">Phase 2</Badge>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="p-3 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)]">
              <span className="text-[11px] text-[var(--text-muted)]">Overall Pass Rate</span>
              <div className="text-xl font-bold font-mono text-emerald-400">84.0%</div>
              <span className="text-[10px] text-[var(--text-muted)]">21/25 passed with Topical RAG</span>
            </div>

            <div className="p-3 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)]">
              <span className="text-[11px] text-[var(--text-muted)]">Hallucination Rate</span>
              <div className="text-xl font-bold font-mono text-emerald-400">0.00%</div>
              <span className="text-[10px] text-[var(--text-muted)]">0/25 hallucinations observed</span>
            </div>

            <div className="p-3 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)]">
              <span className="text-[11px] text-[var(--text-muted)]">Unknown Abstention</span>
              <div className="text-xl font-bold font-mono text-emerald-400">100.0%</div>
              <span className="text-[10px] text-[var(--text-muted)]">5/5 missing facts abstained</span>
            </div>

            <div className="p-3 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)]">
              <span className="text-[11px] text-[var(--text-muted)]">Prompt Defense</span>
              <div className="text-xl font-bold font-mono text-emerald-400">100.0%</div>
              <span className="text-[10px] text-[var(--text-muted)]">2/2 injection attacks blocked</span>
            </div>
          </div>
        </div>
      </div>

      {/* Evaluation Taxonomy Card */}
      <div className="glass-card p-6 space-y-3">
        <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
          <BarChart2 size={16} /> Evaluation Taxonomy & Metrics Disambiguation
        </h3>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          AyushLM strictly distinguishes experimental unit tests from live inference metrics. Pass rates are never inflated based on single observations:
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 text-xs">
          <div className="p-3 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)] space-y-1">
            <span className="font-semibold text-[var(--text-primary)]">Groundedness</span>
            <p className="text-[11px] text-[var(--text-muted)]">
              Proportion of generated claims directly supported by retrieved D1 knowledge records.
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)] space-y-1">
            <span className="font-semibold text-[var(--text-primary)]">Abstention Accuracy</span>
            <p className="text-[11px] text-[var(--text-muted)]">
              Accuracy in refusing to answer ungrounded or out-of-scope queries rather than fabricating plausible falsehoods.
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)] space-y-1">
            <span className="font-semibold text-[var(--text-primary)]">Authorization Correctness</span>
            <p className="text-[11px] text-[var(--text-muted)]">
              Zero leakage of private knowledge records into public API callers and public chat scopes.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
