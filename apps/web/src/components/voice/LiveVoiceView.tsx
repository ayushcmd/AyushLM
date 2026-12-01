import React, { useRef } from 'react';
import {
  ArrowLeft,
  Globe,
  Mic,
  MicOff,
  PhoneOff,
  Captions,
  AlertCircle,
  Sparkles,
  ExternalLink,
  RotateCcw,
  X,
} from 'lucide-react';
import { VoiceOrb } from './VoiceOrb';
import { AmbientParticles } from '../chat/AmbientParticles';
import { useTheme } from '../../context/ThemeContext';
import { FULL_APP_URL } from '../../utils/embed';
import {
  useLiveVoice,
  VOICE_STATE_LABELS,
  type LiveVoiceController,
} from '../../voice/useLiveVoice';

interface LiveVoiceViewProps {
  onBackToChat: () => void;
  embedded?: boolean;
  fullAppUrl?: string;
  variant?: 'standalone' | 'embedded-inline';
  hasMessages?: boolean;
  voiceController?: LiveVoiceController;
  onSelectPrompt?: (prompt: string) => void;
  onRetryVoice?: () => void;
}

const EMBED_SUGGESTIONS = [
  {
    category: 'Identity & Journey',
    text: 'Who is Ayush Raj and what is he studying at IIT Patna?',
  },
  {
    category: 'Projects Inventory',
    text: 'Give me a detailed point-by-point summary of all his verified projects.',
  },
  {
    category: 'General & Technical',
    text: 'Explain how transformer attention works and show a tiny Python snippet.',
  },
  {
    category: 'Creative & Casual',
    text: 'Imagine Ayush Raj builds a billion-dollar AI startup — pitch the story!',
  },
];

const StandaloneLiveVoiceView: React.FC<
  Pick<LiveVoiceViewProps, 'onBackToChat' | 'embedded' | 'fullAppUrl'>
> = ({ onBackToChat, embedded = false, fullAppUrl = FULL_APP_URL }) => {
  const voice = useLiveVoice({ embedded });

  const handleBack = () => {
    voice.cleanupSession('disconnected');
    onBackToChat();
  };

  return (
    <section
      aria-label="AyushLM Live Voice"
      className="flex-1 min-h-0 w-full overflow-y-auto overscroll-contain px-4 py-4 sm:px-8 sm:py-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 max-w-4xl w-full mx-auto py-1 bg-[var(--bg-primary)]">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] rounded-full glass-panel text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-glass-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] transition-colors"
        >
          <ArrowLeft size={15} />
          <span>Back to Chat</span>
        </button>

        <div className="flex items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-panel text-xs font-medium text-[var(--text-secondary)]"
            title="Voice conversations are strictly grounded in public knowledge only"
          >
            <Globe size={12} className="text-[var(--accent)]" />
            <span>Public Knowledge</span>
          </span>

          <button
            type="button"
            onClick={() => voice.setShowCaptions((prev) => !prev)}
            aria-pressed={voice.showCaptions}
            aria-label="Toggle live captions"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-[36px] rounded-full glass-panel text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] ${
              voice.showCaptions
                ? 'text-[var(--accent)] border-[var(--border-glass-hover)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            <Captions size={14} />
            <span>Captions</span>
          </button>
        </div>
      </header>

      {/* Main Centered Stage */}
      <div className="flex flex-col items-center justify-center max-w-2xl w-full min-h-full mx-auto text-center gap-3 sm:gap-5 py-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            AyushLM Live
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Personal intelligence, in conversation.
          </p>
        </div>

        {/* Central Blue Glass Orb */}
        <VoiceOrb state={voice.sessionState} audioLevel={voice.audioLevel} />

        {/* Live Session State */}
        <div aria-live="polite" className="space-y-1.5 min-h-[28px]">
          <p className="text-sm font-medium tracking-wide text-[var(--accent)]">
            {VOICE_STATE_LABELS[voice.sessionState]}
          </p>
          {voice.isSessionActive && (
            <p className="text-[11px] text-[var(--text-muted)]">
              {embedded ? '' : `${voice.activeModel} \u2022 `}
              {voice.isMuted ? 'Microphone muted' : 'Speak naturally or interrupt anytime'}
            </p>
          )}
        </div>

        {/* Optional Ephemeral Captions */}
        {voice.showCaptions && voice.captionText && (
          <div
            className="glass-panel px-4 py-2.5 max-w-lg w-full text-xs text-[var(--text-primary)] leading-relaxed"
            aria-live="polite"
          >
            <span className="font-semibold text-[var(--accent)] mr-1.5">
              {voice.captionText.role === 'user' ? 'You:' : 'AyushLM:'}
            </span>
            <span>{voice.captionText.text}</span>
          </div>
        )}

        {/* Error / Notice Banners */}
        {voice.errorMessage && (
          <div
            role="alert"
            className="glass-panel px-4 py-3 max-w-md w-full border-red-500/40 bg-red-950/25 text-xs text-red-200 flex items-start gap-2.5 text-left"
          >
            <AlertCircle size={16} className="shrink-0 text-red-400 mt-0.5" />
            <div className="space-y-2 flex-1">
              <p>{voice.errorMessage}</p>
              {voice.showFullAppFallback && (
                <a
                  href={fullAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-medium text-[var(--accent)] hover:underline"
                >
                  <span>Open Full AyushLM</span>
                  <ExternalLink size={12} />
                </a>
              )}
            </div>
          </div>
        )}

        {!voice.errorMessage && voice.noticeMessage && (
          <div className="glass-panel px-4 py-2.5 max-w-md w-full text-xs text-[var(--text-secondary)]">
            {voice.noticeMessage}
          </div>
        )}

        {/* Consent Disclosure & Start Trigger when Idle / Disconnected / Error */}
        {!voice.isSessionActive && (
          <div className="glass-panel p-4 sm:p-5 max-w-md w-full space-y-3.5 text-left">
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {voice.disclosureText}
            </p>
            {!voice.statusLoading && !voice.voiceEnabled && (
              <p className="text-xs text-amber-300">
                Live voice is currently disabled in gateway configuration.
              </p>
            )}
            <button
              type="button"
              onClick={() => void voice.startSession()}
              disabled={!voice.statusLoading && !voice.voiceEnabled}
              className="w-full min-h-[44px] rounded-full px-5 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 bg-gradient-to-b from-[var(--send-top)] to-[var(--send-bottom)] text-[var(--send-ink)] shadow-md hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] transition-all"
            >
              <Sparkles size={15} />
              <span>Start Voice Session</span>
            </button>
          </div>
        )}

        {/* Active Session Controls */}
        {voice.isSessionActive && (
          <div className="flex items-center justify-center gap-4 pt-1">
            <button
              type="button"
              onClick={voice.toggleMute}
              aria-label={voice.isMuted ? 'Unmute microphone' : 'Mute microphone'}
              aria-pressed={voice.isMuted}
              className={`w-12 h-12 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] ${
                voice.isMuted
                  ? 'bg-slate-700/70 border-slate-400/50 text-slate-200'
                  : 'glass-panel text-[var(--text-primary)] hover:border-[var(--border-glass-hover)]'
              }`}
              title={voice.isMuted ? 'Unmute microphone' : 'Mute microphone'}
            >
              {voice.isMuted ? <MicOff size={18} /> : <Mic size={18} />}
            </button>

            <button
              type="button"
              onClick={voice.endSession}
              aria-label="End voice session"
              className="w-12 h-12 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center bg-rose-700/90 hover:bg-rose-600 text-white shadow-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
              title="End voice session"
            >
              <PhoneOff size={18} />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};

const EmbeddedInlineLiveVoiceView: React.FC<LiveVoiceViewProps> = ({
  onBackToChat,
  fullAppUrl = FULL_APP_URL,
  hasMessages = false,
  voiceController,
  onSelectPrompt,
  onRetryVoice,
}) => {
  const logoRef = useRef<HTMLImageElement>(null);
  const { animatedBackground } = useTheme();
  const fallbackVoice = useLiveVoice({ embedded: true, deferStatusFetch: true });
  const voice = voiceController ?? fallbackVoice;

  const handleCloseToText = () => {
    voice.cleanupSession('disconnected');
    voice.clearError();
    onBackToChat();
  };

  const compactControls = (
    <div className="flex items-center justify-center gap-2 flex-wrap">
      {voice.isSessionActive ? (
        <>
          <button
            type="button"
            onClick={voice.toggleMute}
            aria-label={voice.isMuted ? 'Unmute microphone' : 'Mute microphone'}
            aria-pressed={voice.isMuted}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-full border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] ${
              voice.isMuted
                ? 'bg-slate-700/70 border-slate-400/50 text-slate-100'
                : 'glass-panel text-[var(--text-primary)] hover:border-[var(--border-glass-hover)]'
            }`}
            title={voice.isMuted ? 'Unmute microphone' : 'Mute microphone'}
          >
            {voice.isMuted ? <MicOff size={14} /> : <Mic size={14} />}
            <span>{voice.isMuted ? 'Unmute' : 'Mute'}</span>
          </button>

          <button
            type="button"
            onClick={() => voice.setShowCaptions((prev) => !prev)}
            aria-pressed={voice.showCaptions}
            aria-label="Toggle live captions"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-full glass-panel text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] ${
              voice.showCaptions
                ? 'text-[var(--accent)] border-[var(--border-glass-hover)]'
                : 'text-[var(--text-secondary)]'
            }`}
            title="Toggle live captions"
          >
            <Captions size={14} />
            <span>Captions</span>
          </button>

          <button
            type="button"
            onClick={() => {
              voice.endSession();
              onBackToChat();
            }}
            aria-label="End voice session"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-full bg-rose-700/90 hover:bg-rose-600 text-white text-xs font-medium shadow-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
            title="End voice session"
          >
            <PhoneOff size={14} />
            <span>End Voice</span>
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={() => (onRetryVoice ? onRetryVoice() : void voice.startSession())}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-full bg-gradient-to-b from-[var(--send-top)] to-[var(--send-bottom)] text-[var(--send-ink)] text-xs font-semibold shadow-sm hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
          >
            <RotateCcw size={13} />
            <span>Retry Voice</span>
          </button>

          <button
            type="button"
            onClick={handleCloseToText}
            aria-label="Close voice panel"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-full glass-panel text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X size={13} />
            <span>Use Text Only</span>
          </button>
        </>
      )}
    </div>
  );

  // Compact dock above Composer when conversation messages exist
  if (hasMessages) {
    return (
      <section
        aria-label="AyushLM Integrated Live Voice"
        className="shrink-0 w-[min(96%,72rem)] mx-auto mb-1.5 px-3 py-2 glass-panel flex flex-col gap-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <VoiceOrb
              state={voice.sessionState}
              audioLevel={voice.audioLevel}
              sizeClass="w-[64px] h-[64px] sm:w-[76px] sm:h-[76px]"
            />
            <div className="min-w-0 text-left" aria-live="polite">
              <p className="text-xs sm:text-sm font-semibold text-[var(--accent)] truncate">
                {VOICE_STATE_LABELS[voice.sessionState]}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] truncate">
                {voice.isMuted ? 'Microphone muted' : 'Public Knowledge • Talk or type below'}
              </p>
            </div>
          </div>

          {compactControls}
        </div>

        {voice.showCaptions && voice.captionText && (
          <div
            className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-glass)] text-xs text-[var(--text-primary)] leading-snug"
            aria-live="polite"
          >
            <span className="font-semibold text-[var(--accent)] mr-1.5">
              {voice.captionText.role === 'user' ? 'You:' : 'AyushLM:'}
            </span>
            <span>{voice.captionText.text}</span>
          </div>
        )}

        {voice.errorMessage && (
          <div
            role="alert"
            className="px-3 py-2 rounded-xl border border-red-500/40 bg-red-950/25 text-xs text-red-200 flex items-center justify-between gap-2 flex-wrap"
          >
            <span className="flex items-center gap-1.5">
              <AlertCircle size={14} className="shrink-0 text-red-400" />
              <span>{voice.errorMessage}</span>
            </span>
            {voice.showFullAppFallback && (
              <a
                href={fullAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
              >
                <span>Open Full AyushLM</span>
                <ExternalLink size={12} />
              </a>
            )}
          </div>
        )}
      </section>
    );
  }

  // Center workspace unified voice + welcome view before first typed message
  return (
    <section
      aria-label="AyushLM Integrated Live Voice"
      className="welcome-scroll"
      style={{ position: 'relative', isolation: 'isolate' }}
    >
      {animatedBackground && <AmbientParticles anchorRef={logoRef} />}
      <div className="welcome-content embed-voice-welcome" style={{ position: 'relative', zIndex: 1 }}>
        <div className="flex flex-col items-center space-y-1.5">
          <div className="flex items-center gap-2.5">
            <img
              ref={logoRef}
              src="/branding/logo.webp"
              alt="AyushLM"
              className="w-9 h-9 sm:w-11 sm:h-11 object-contain"
            />
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              Ask AyushLM Anything
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-lg">
            Verified intelligence on Ayush Raj&apos;s work and portfolio, in live voice and text.
          </p>
        </div>

        {/* Centered Reactive Orb */}
        <div className="flex flex-col items-center gap-2">
          <VoiceOrb
            state={voice.sessionState}
            audioLevel={voice.audioLevel}
            sizeClass="w-[clamp(108px,20dvh,172px)] h-[clamp(108px,20dvh,172px)] sm:w-[clamp(124px,22dvh,190px)] sm:h-[clamp(124px,22dvh,190px)]"
          />

          <div aria-live="polite" className="space-y-1">
            <p className="text-sm font-medium tracking-wide text-[var(--accent)]">
              {VOICE_STATE_LABELS[voice.sessionState]}
            </p>
            {voice.isSessionActive && (
              <p className="text-[11px] text-[var(--text-muted)]">
                Public Knowledge &bull; {voice.isMuted ? 'Microphone muted' : 'Speak naturally or type below'}
              </p>
            )}
          </div>

          {voice.showCaptions && voice.captionText && (
            <div
              className="glass-panel px-3.5 py-2 max-w-lg w-full text-xs text-[var(--text-primary)] leading-relaxed"
              aria-live="polite"
            >
              <span className="font-semibold text-[var(--accent)] mr-1.5">
                {voice.captionText.role === 'user' ? 'You:' : 'AyushLM:'}
              </span>
              <span>{voice.captionText.text}</span>
            </div>
          )}

          {voice.errorMessage && (
            <div
              role="alert"
              className="glass-panel px-4 py-2.5 max-w-md w-full border-red-500/40 bg-red-950/25 text-xs text-red-200 flex items-start gap-2.5 text-left"
            >
              <AlertCircle size={15} className="shrink-0 text-red-400 mt-0.5" />
              <div className="space-y-1.5 flex-1">
                <p>{voice.errorMessage}</p>
                {voice.showFullAppFallback && (
                  <a
                    href={fullAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-[var(--accent)] hover:underline"
                  >
                    <span>Open Full AyushLM</span>
                    <ExternalLink size={12} />
                  </a>
                )}
              </div>
            </div>
          )}

          {compactControls}
        </div>

        {/* Retained Suggested Questions (compact grid) */}
        {onSelectPrompt && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5 w-full">
            {EMBED_SUGGESTIONS.map((s, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onSelectPrompt(s.text)}
                className="glass-card suggestion embed-suggestion flex flex-col text-left"
              >
                <span className="text-[11px] font-semibold text-[var(--accent)] mb-0.5">
                  {s.category}
                </span>
                <span className="text-xs sm:text-sm text-[var(--text-primary)] leading-snug">
                  &ldquo;{s.text}&rdquo;
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export const LiveVoiceView: React.FC<LiveVoiceViewProps> = (props) => {
  if (props.variant === 'embedded-inline') {
    return <EmbeddedInlineLiveVoiceView {...props} />;
  }
  return (
    <StandaloneLiveVoiceView
      onBackToChat={props.onBackToChat}
      embedded={props.embedded}
      fullAppUrl={props.fullAppUrl}
    />
  );
};
