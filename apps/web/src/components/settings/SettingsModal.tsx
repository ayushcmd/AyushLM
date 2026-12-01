import React, { useState, useRef } from 'react';
import {
  Sun,
  Moon,
  Monitor,
  Download,
  Upload,
  Trash2,
  HardDrive,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { useTheme } from '../../context/ThemeContext';
import { useChat } from '../../context/ChatContext';
import { useAuth } from '../../context/AuthContext';
import * as db from '../../storage/db';
import { FULL_APP_URL } from '../../utils/embed';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  embedded?: boolean;
  fullAppUrl?: string;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  embedded = false,
  fullAppUrl = FULL_APP_URL,
}) => {
  const { theme, setTheme, animatedBackground, setAnimatedBackground } = useTheme();
  const { isTemporary, setTemporary, clearCurrentNamespaceHistory, refreshConversations } = useChat();
  const { authenticated } = useAuth();
  const namespace = authenticated ? 'owner' : 'guest';

  const [confirmClear, setConfirmClear] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [isPersisted, setIsPersisted] = useState<boolean | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExportAll = async () => {
    try {
      const jsonStr = await db.exportAllConversations(namespace);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ayushlm_${namespace}_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(`Export failed: ${err.message}`);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const count = await db.importConversationsBackup(text, namespace);
      setImportStatus(`Successfully restored ${count} conversation(s).`);
      await refreshConversations();
      setTimeout(() => setImportStatus(null), 4000);
    } catch (err: any) {
      setImportStatus(`Import failed: ${err.message}`);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const checkPersistence = async () => {
    const persisted = await db.ensureDurableStorage();
    setIsPersisted(persisted);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={embedded ? 'Appearance Settings' : 'Settings & Local Preferences'}
      maxWidth="md"
    >
      <div className="space-y-6 text-sm">
        {/* 1. Theme Configuration */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider block">
            Appearance
          </label>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              aria-pressed={theme === 'dark'}
              onClick={() => setTheme('dark')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs font-medium transition-all ${
                theme === 'dark'
                  ? 'border-[var(--accent)] bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
                  : 'border-[var(--border-glass)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
              }`}
            >
              <Moon size={14} /> Dark
            </button>
            <button
              type="button"
              aria-pressed={theme === 'light'}
              onClick={() => setTheme('light')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs font-medium transition-all ${
                theme === 'light'
                  ? 'border-[var(--accent)] bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
                  : 'border-[var(--border-glass)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
              }`}
            >
              <Sun size={14} /> Light
            </button>
            <button
              type="button"
              aria-pressed={theme === 'system'}
              onClick={() => setTheme('system')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl border text-xs font-medium transition-all ${
                theme === 'system'
                  ? 'border-[var(--accent)] bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
                  : 'border-[var(--border-glass)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
              }`}
            >
              <Monitor size={14} /> System
            </button>
          </div>
        </div>

        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="block font-medium">Animated Background</span>
            <span className="block text-xs text-[var(--text-secondary)]">
              Subtle interactive particles on the welcome screen.
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            aria-label="Animated Background"
            checked={animatedBackground}
            onChange={(event) => setAnimatedBackground(event.target.checked)}
            className="w-5 h-5 shrink-0 accent-[var(--accent)]"
          />
        </label>

        {embedded ? (
          <div className="pt-4 border-t border-[var(--border-glass)] text-xs text-[var(--text-muted)] space-y-3">
            <div className="flex items-center gap-2 text-[var(--text-secondary)] font-medium">
              <ShieldCheck size={14} className="text-[var(--accent)] shrink-0" />
              <span>Public Knowledge Scope &bull; Ephemeral Embedded Session</span>
            </div>
            <p className="leading-relaxed">
              Conversations inside this embedded frame stay isolated from standalone history and are never stored permanently on the server.
            </p>
            <a
              href={fullAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline"
            >
              <span>Open Full AyushLM</span>
              <ExternalLink size={12} />
            </a>
          </div>
        ) : (
          <>
            {/* 2. Chat Privacy & Local Storage */}
            <div className="space-y-3 pt-3 border-t border-[var(--border-glass)]">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-medium text-sm text-[var(--text-primary)]">Temporary Chat</span>
                  <p className="text-xs text-[var(--text-muted)]">Do not save messages to local IndexedDB</p>
                </div>
                <input
                  type="checkbox"
                  checked={isTemporary}
                  onChange={(e) => setTemporary(e.target.checked)}
                  className="w-4 h-4 rounded accent-neutral-400 cursor-pointer"
                />
              </div>

              <div className="space-y-2 pt-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider block">
                  Local Chat History ({namespace} namespace)
                </label>
                <p className="text-xs text-[var(--text-muted)]">
                  All conversations are stored strictly inside your browser&apos;s IndexedDB and never written to server disks.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="sm" variant="secondary" onClick={handleExportAll}>
                    <Download size={13} /> Export JSON
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => fileInputRef.current?.click()}>
                    <Upload size={13} /> Import Backup
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={handleImportFile}
                  />
                </div>
                {importStatus && <p className="text-xs text-[var(--text-secondary)] font-mono mt-1">{importStatus}</p>}
              </div>

              {/* Clear history */}
              <div className="pt-2">
                {confirmClear ? (
                  <div className="p-3 rounded-xl bg-red-950/40 border border-red-800/50 space-y-2">
                    <p className="text-xs text-red-200">
                      Are you sure you want to delete all {namespace} chat history? This cannot be undone.
                    </p>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={async () => {
                          await clearCurrentNamespaceHistory();
                          setConfirmClear(false);
                          onClose();
                        }}
                      >
                        Yes, Delete Everything
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirmClear(false)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button size="sm" variant="danger" onClick={() => setConfirmClear(true)}>
                    <Trash2 size={13} /> Clear {namespace} History
                  </Button>
                )}
              </div>
            </div>

            {/* 3. Eviction Defense */}
            <div className="space-y-2 pt-3 border-t border-[var(--border-glass)]">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-medium text-sm text-[var(--text-primary)] flex items-center gap-1.5">
                    <HardDrive size={14} /> Persistent Storage
                  </span>
                  <p className="text-xs text-[var(--text-muted)]">
                    Protect local IndexedDB from mobile browser eviction
                  </p>
                </div>
                <Button size="sm" variant="secondary" onClick={checkPersistence}>
                  {isPersisted === true ? 'Persisted' : isPersisted === false ? 'Denied' : 'Request'}
                </Button>
              </div>
            </div>

            {/* 4. About AyushLM */}
            <div className="pt-4 border-t border-[var(--border-glass)] text-xs text-[var(--text-muted)] space-y-1">
              <div className="flex items-center gap-2 text-[var(--text-secondary)] font-medium">
                <img src="/branding/logo.webp" alt="AyushLM" className="w-4 h-4 rounded object-contain" />
                <span>AyushLM Platform v2.0.0</span>
              </div>
              <p>Model: ayushlm-v1 (Groq GPT-OSS 20B / 120B)</p>
              <p>Database: Cloudflare D1 + Workers Edge Gateway</p>
              <p>Author &amp; Operator: Ayush Raj (ayushcmd)</p>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};
