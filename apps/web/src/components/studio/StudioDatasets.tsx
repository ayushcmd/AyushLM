import React, { useEffect, useState, useRef } from 'react';
import { FileText, RefreshCw, Upload, CheckCircle2, AlertCircle, FileCode } from 'lucide-react';
import { api } from '../../api/client';
import { Button } from '../ui/Button';

export const StudioDatasets: React.FC = () => {
  const [sources, setSources] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewContent, setPreviewContent] = useState<string | null>(null);
  const [previewFileName, setPreviewFileName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    async function loadSources() {
      try {
        const data = await api.getKnowledgeSources();
        setSources(data);
      } catch (err) {
        console.error('Failed to load sources', err);
      } finally {
        setLoading(false);
      }
    }
    loadSources();
  }, []);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPreviewFileName(file.name);
    const text = await file.text();
    setPreviewContent(text);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Knowledge Datasets & Hybrid Synchronization
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">
          Source documents, heading-aware chunking status, and local Markdown synchronization.
        </p>
      </div>

      {/* Sync Strategy Explanation */}
      <div className="p-4 rounded-xl bg-[var(--bg-glass)] border border-[var(--border-glass)] flex items-start gap-3 text-xs text-[var(--text-secondary)]">
        <RefreshCw size={16} className="text-neutral-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-medium text-[var(--text-primary)]">Hybrid Knowledge Synchronization Architecture</p>
          <p className="leading-relaxed">
            AyushLM uses heading-aware parsing to extract atomic chunks from local Markdown documents. In accordance with privacy rules, full datasets are maintained locally on the developer machine and synchronized into SQLite/D1 via the local ingestion CLI (<code className="font-mono text-neutral-300">npm run knowledge:ingest</code>).
          </p>
        </div>
      </div>

      {/* Knowledge Sources Table */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Registered Knowledge Sources</h2>
        <div className="border border-[var(--border-glass)] rounded-2xl overflow-hidden bg-[var(--bg-surface)] shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-glass)] bg-[var(--bg-glass)] text-[var(--text-muted)] uppercase tracking-wider font-mono text-[11px]">
              <tr>
                <th className="px-4 py-3">Source Document</th>
                <th className="px-4 py-3">Content SHA-256</th>
                <th className="px-4 py-3">Records</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-glass)]">
              {sources.map((src) => (
                <tr key={src.id} className="hover:bg-[var(--bg-surface-hover)] transition-colors">
                  <td className="px-4 py-3 font-medium text-[var(--text-primary)] flex items-center gap-2">
                    <FileText size={14} className="text-neutral-400" />
                    {src.source_name || src.id}
                  </td>
                  <td className="px-4 py-3 font-mono text-[var(--text-muted)] text-[11px]">
                    {src.content_hash?.slice(0, 16)}...
                  </td>
                  <td className="px-4 py-3 font-mono">{src.record_count ?? 'Active'}</td>
                  <td className="px-4 py-3 text-emerald-400 flex items-center gap-1 font-medium">
                    <CheckCircle2 size={13} /> Synchronized
                  </td>
                </tr>
              ))}
              {sources.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-[var(--text-muted)]">
                    {loading ? 'Checking sources...' : 'No external source records registered in local D1.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Local Markdown Import & Preview */}
      <div className="space-y-3 pt-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Document Preview & Import Inspector</h2>
          <Button size="sm" variant="secondary" onClick={() => fileInputRef.current?.click()}>
            <Upload size={14} /> Inspect Markdown File
          </Button>
          <input ref={fileInputRef} type="file" accept=".md,.markdown" className="hidden" onChange={handleFileSelect} />
        </div>

        {previewContent ? (
          <div className="glass-card p-4 space-y-3">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] border-b border-[var(--border-glass)] pb-2">
              <span className="font-medium text-[var(--text-primary)] flex items-center gap-1.5">
                <FileCode size={14} /> {previewFileName}
              </span>
              <span className="font-mono text-[var(--text-muted)]">{previewContent.length} bytes</span>
            </div>
            <pre className="p-3 rounded-xl bg-black/50 text-neutral-300 font-mono text-xs overflow-x-auto max-h-60 leading-relaxed">
              {previewContent}
            </pre>
          </div>
        ) : (
          <div className="p-8 border border-dashed border-[var(--border-glass)] rounded-2xl text-center text-xs text-[var(--text-muted)]">
            Select any local Markdown document to inspect its structure and heading paths before ingestion.
          </div>
        )}
      </div>
    </div>
  );
};
