import React from 'react';
import { Mic, MessageSquareText, Sparkles } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { DEFAULT_VOICE_DISCLOSURE } from '../../voice/useLiveVoice';

interface VoicePermissionModalProps {
  isOpen: boolean;
  disclosureText?: string;
  onEnableVoice: () => void;
  onContinueWithText: () => void;
}

export const VoicePermissionModal: React.FC<VoicePermissionModalProps> = ({
  isOpen,
  disclosureText = DEFAULT_VOICE_DISCLOSURE,
  onEnableVoice,
  onContinueWithText,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onContinueWithText}
      title="Talk Naturally with AyushLM"
      description="Live voice and text intelligence in one workspace"
      maxWidth="sm"
    >
      <div className="space-y-4 text-sm">
        <div className="flex items-center gap-3.5 p-3 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-glass)]">
          <div className="w-11 h-11 rounded-2xl glass-panel flex items-center justify-center shrink-0">
            <img src="/branding/logo.webp" alt="AyushLM" className="w-7 h-7 object-contain" />
          </div>
          <div className="min-w-0">
            <p className="font-medium text-[var(--text-primary)] flex items-center gap-1.5">
              <Sparkles size={14} className="text-[var(--accent)] shrink-0" />
              <span>Enable AyushLM Live Voice</span>
            </p>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
              Hear a brief spoken welcome and ask questions hands-free, or switch to typing anytime.
            </p>
          </div>
        </div>

        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
          {disclosureText}
        </p>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={onEnableVoice}
            className="flex-1 min-h-[44px] rounded-full px-4 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 bg-gradient-to-b from-[var(--send-top)] to-[var(--send-bottom)] text-[var(--send-ink)] shadow-md hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] transition-all"
          >
            <Mic size={16} />
            <span>Enable Voice</span>
          </button>

          <button
            type="button"
            onClick={onContinueWithText}
            className="flex-1 min-h-[44px] rounded-full px-4 py-2.5 text-sm font-medium flex items-center justify-center gap-2 glass-panel text-[var(--text-primary)] hover:border-[var(--border-glass-hover)] hover:bg-[var(--bg-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] transition-all"
          >
            <MessageSquareText size={15} />
            <span>Continue with Text</span>
          </button>
        </div>
      </div>
    </Modal>
  );
};
