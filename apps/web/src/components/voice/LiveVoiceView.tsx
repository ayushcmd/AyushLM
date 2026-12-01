import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Globe, Mic, MicOff, PhoneOff, Captions, AlertCircle, Sparkles, ExternalLink } from 'lucide-react';
import { api, publicApi } from '../../api/client';
import type { VoiceStatusResponse } from '../../types';
import { LiveVoiceAudioEngine, isVoiceAudioSupported } from '../../voice/audioEngine';
import { VoiceOrb, type VoiceSessionState } from './VoiceOrb';
import { FULL_APP_URL } from '../../utils/embed';

interface LiveVoiceViewProps {
  onBackToChat: () => void;
  embedded?: boolean;
  fullAppUrl?: string;
}

const DEFAULT_DISCLOSURE =
  'AyushLM Live uses Google Gemini Free Tier to process your voice and relevant public knowledge. Under Google Free Tier terms, submitted audio and context may be used by Google to improve its products. Please avoid sharing sensitive or private information.';

const STATE_LABELS: Record<VoiceSessionState, string> = {
  idle: 'Idle...',
  requesting_permission: 'Requesting microphone...',
  connecting: 'Connecting...',
  listening: 'Listening...',
  processing: 'Thinking...',
  speaking: 'Speaking...',
  muted: 'Muted',
  disconnected: 'Disconnected',
  error: 'Connection Error',
};

function mapMicrophoneError(err: unknown, embedded = false): { message: string; isPermissionOrEmbedBlocked: boolean } {
  const name = (err as any)?.name || '';
  const msg = (err as any)?.message || '';
  if (msg === 'INSECURE_CONTEXT') {
    return {
      message: 'Live voice requires a secure HTTPS connection for microphone access.',
      isPermissionOrEmbedBlocked: true,
    };
  }
  if (msg === 'UNSUPPORTED_BROWSER') {
    return {
      message: embedded
        ? 'Your browser or embedded iframe permissions do not support real-time microphone capture here.'
        : 'Your browser does not support real-time microphone audio capture.',
      isPermissionOrEmbedBlocked: true,
    };
  }
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return {
      message: embedded
        ? 'Microphone access was blocked in this embedded view. Check browser site permissions or open Full AyushLM in a new tab.'
        : 'Microphone access was denied. Please allow microphone permissions in your browser and try again.',
      isPermissionOrEmbedBlocked: true,
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      message: 'No microphone was detected on this device.',
      isPermissionOrEmbedBlocked: false,
    };
  }
  return {
    message: 'Unable to access your microphone. Please check your audio device settings.',
    isPermissionOrEmbedBlocked: false,
  };
}

function mapSessionEndReason(reason?: string): string | null {
  switch (reason) {
    case 'max_duration':
      return 'Session ended after reaching the 5-minute maximum duration.';
    case 'idle_timeout':
      return 'Session ended due to inactivity.';
    case 'provider_go_away':
      return 'Live voice session closed by the provider. You can start a new session anytime.';
    case 'upstream_error':
    case 'error_upstream_closed':
      return 'Live voice provider encountered an unexpected error.';
    default:
      return null;
  }
}

export const LiveVoiceView: React.FC<LiveVoiceViewProps> = ({
  onBackToChat,
  embedded = false,
  fullAppUrl = FULL_APP_URL,
}) => {
  const voiceApi = embedded ? publicApi : api;
  const [statusInfo, setStatusInfo] = useState<VoiceStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [sessionState, setSessionState] = useState<VoiceSessionState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showFullAppFallback, setShowFullAppFallback] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [showCaptions, setShowCaptions] = useState(false);
  const [captionText, setCaptionText] = useState<{ role: 'user' | 'assistant'; text: string } | null>(null);
  const [activeModel, setActiveModel] = useState<string>('gemini-3.8-live');

  const wsRef = useRef<WebSocket | null>(null);
  const engineRef = useRef<LiveVoiceAudioEngine | null>(null);
  const mutedRef = useRef(false);
  const isMountedRef = useRef(true);
  const levelRafRef = useRef<number>(0);

  mutedRef.current = isMuted;

  const cleanupSession = useCallback((nextState: VoiceSessionState = 'disconnected') => {
    if (levelRafRef.current) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = 0;
    }

    if (wsRef.current) {
      const ws = wsRef.current;
      wsRef.current = null;
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'stop' }));
        }
        ws.close(1000, 'client_ended');
      } catch {
        // Ignore close errors
      }
    }

    if (engineRef.current) {
      engineRef.current.dispose();
      engineRef.current = null;
    }

    if (isMountedRef.current) {
      setAudioLevel(0);
      setIsMuted(false);
      setSessionState(nextState);
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    let active = true;
    voiceApi
      .getVoiceStatus()
      .then((data) => {
        if (!active) return;
        setStatusInfo(data);
        if (data.model) setActiveModel(data.model);
      })
      .catch(() => {
        if (!active) return;
        setStatusInfo(null);
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });

    const handlePageHide = () => {
      cleanupSession('disconnected');
    };
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      active = false;
      isMountedRef.current = false;
      window.removeEventListener('pagehide', handlePageHide);
      cleanupSession('disconnected');
    };
  }, [cleanupSession, voiceApi]);

  const startOutputMeter = useCallback(() => {
    if (levelRafRef.current) cancelAnimationFrame(levelRafRef.current);
    const poll = () => {
      if (!isMountedRef.current || !engineRef.current) return;
      if (engineRef.current.isPlaying()) {
        setAudioLevel(engineRef.current.getOutputLevel());
      }
      levelRafRef.current = requestAnimationFrame(poll);
    };
    levelRafRef.current = requestAnimationFrame(poll);
  }, []);

  const handleStartSession = async () => {
    setErrorMessage(null);
    setShowFullAppFallback(false);
    setNoticeMessage(null);
    setCaptionText(null);

    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      const mapped = mapMicrophoneError(new Error('INSECURE_CONTEXT'), embedded);
      setSessionState('error');
      setErrorMessage(mapped.message);
      setShowFullAppFallback(embedded && mapped.isPermissionOrEmbedBlocked);
      return;
    }

    if (!isVoiceAudioSupported()) {
      const mapped = mapMicrophoneError(new Error('UNSUPPORTED_BROWSER'), embedded);
      setSessionState('error');
      setErrorMessage(mapped.message);
      setShowFullAppFallback(embedded && mapped.isPermissionOrEmbedBlocked);
      return;
    }

    if (statusInfo && !statusInfo.enabled) {
      setSessionState('error');
      setErrorMessage('AyushLM Live voice is currently disabled by the owner.');
      return;
    }

    setSessionState('requesting_permission');
    const engine = new LiveVoiceAudioEngine({
      onAudioChunk: (base64) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'audio', data: base64 }));
        }
      },
      onInputLevel: (lvl) => {
        if (isMountedRef.current && !engine.isPlaying() && !mutedRef.current) {
          setAudioLevel(lvl);
        }
      },
      onOutputStateChange: (playing) => {
        if (!isMountedRef.current) return;
        if (playing) {
          setSessionState('speaking');
        } else {
          setSessionState(mutedRef.current ? 'muted' : 'listening');
          setAudioLevel(0);
        }
      },
    });
    engineRef.current = engine;

    try {
      await engine.startCapture();
    } catch (err) {
      cleanupSession('error');
      const mapped = mapMicrophoneError(err, embedded);
      setErrorMessage(mapped.message);
      setShowFullAppFallback(embedded && mapped.isPermissionOrEmbedBlocked);
      return;
    }

    setSessionState('connecting');
    const ws = new WebSocket(voiceApi.getVoiceWsUrl());
    wsRef.current = ws;

    ws.onopen = () => {
      startOutputMeter();
    };

    ws.onmessage = (event) => {
      if (!isMountedRef.current) return;
      let msg: any;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }

      if (msg.type === 'session_ready') {
        if (msg.model) setActiveModel(msg.model);
        setSessionState(mutedRef.current ? 'muted' : 'listening');
        return;
      }

      if (msg.type === 'tool_status') {
        if (msg.status === 'searching' && !engine.isPlaying()) {
          setSessionState('processing');
        }
        return;
      }

      if (msg.type === 'audio' && typeof msg.data === 'string') {
        engine.enqueueOutputAudio(msg.data);
        return;
      }

      if (msg.type === 'interrupted') {
        engine.clearPlaybackQueue();
        setSessionState(mutedRef.current ? 'muted' : 'listening');
        return;
      }

      if (msg.type === 'transcript' && typeof msg.text === 'string') {
        setCaptionText({
          role: msg.role === 'user' ? 'user' : 'assistant',
          text: msg.text,
        });
        return;
      }

      if (msg.type === 'turn_complete') {
        if (!engine.isPlaying()) {
          setSessionState(mutedRef.current ? 'muted' : 'listening');
        }
        return;
      }

      if (msg.type === 'error') {
        setErrorMessage(msg.message || 'Voice session error occurred.');
        cleanupSession('error');
        return;
      }

      if (msg.type === 'session_ended') {
        const notice = mapSessionEndReason(msg.reason);
        if (notice) setNoticeMessage(notice);
        cleanupSession('disconnected');
      }
    };

    ws.onerror = () => {
      if (!isMountedRef.current) return;
      setErrorMessage('Could not establish a live voice connection. Please try again.');
      cleanupSession('error');
    };

    ws.onclose = (ev) => {
      if (!isMountedRef.current || !wsRef.current) return;
      if (ev.code !== 1000 && ev.code !== 1001) {
        setErrorMessage('Voice connection closed unexpectedly.');
        cleanupSession('error');
      } else {
        cleanupSession('disconnected');
      }
    };
  };

  const handleToggleMute = () => {
    if (!engineRef.current) return;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    engineRef.current.setMuted(nextMuted);
    if (!engineRef.current.isPlaying()) {
      setSessionState(nextMuted ? 'muted' : 'listening');
    }
  };

  const handleEndSession = () => {
    setNoticeMessage('Voice session ended.');
    cleanupSession('idle');
  };

  const handleBack = () => {
    cleanupSession('disconnected');
    onBackToChat();
  };

  const isSessionActive =
    sessionState === 'requesting_permission' ||
    sessionState === 'connecting' ||
    sessionState === 'listening' ||
    sessionState === 'processing' ||
    sessionState === 'speaking' ||
    sessionState === 'muted';

  const disclosureText = statusInfo?.disclosure || DEFAULT_DISCLOSURE;
  const voiceEnabled = statusInfo?.enabled ?? true;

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
            onClick={() => setShowCaptions((prev) => !prev)}
            aria-pressed={showCaptions}
            aria-label="Toggle live captions"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] sm:min-h-[36px] rounded-full glass-panel text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] ${
              showCaptions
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
        <VoiceOrb state={sessionState} audioLevel={audioLevel} />

        {/* Live Session State */}
        <div aria-live="polite" className="space-y-1.5 min-h-[28px]">
          <p className="text-sm font-medium tracking-wide text-[var(--accent)]">
            {STATE_LABELS[sessionState]}
          </p>
          {isSessionActive && (
            <p className="text-[11px] text-[var(--text-muted)]">
              {embedded ? '' : `${activeModel} \u2022 `}
              {isMuted ? 'Microphone muted' : 'Speak naturally or interrupt anytime'}
            </p>
          )}
        </div>

        {/* Optional Ephemeral Captions */}
        {showCaptions && captionText && (
          <div
            className="glass-panel px-4 py-2.5 max-w-lg w-full text-xs text-[var(--text-primary)] leading-relaxed"
            aria-live="polite"
          >
            <span className="font-semibold text-[var(--accent)] mr-1.5">
              {captionText.role === 'user' ? 'You:' : 'AyushLM:'}
            </span>
            <span>{captionText.text}</span>
          </div>
        )}

        {/* Error / Notice Banners */}
        {errorMessage && (
          <div
            role="alert"
            className="glass-panel px-4 py-3 max-w-md w-full border-red-500/40 bg-red-950/25 text-xs text-red-200 flex items-start gap-2.5 text-left"
          >
            <AlertCircle size={16} className="shrink-0 text-red-400 mt-0.5" />
            <div className="space-y-2 flex-1">
              <p>{errorMessage}</p>
              {showFullAppFallback && (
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

        {!errorMessage && noticeMessage && (
          <div className="glass-panel px-4 py-2.5 max-w-md w-full text-xs text-[var(--text-secondary)]">
            {noticeMessage}
          </div>
        )}

        {/* Consent Disclosure & Start Trigger when Idle / Disconnected / Error */}
        {!isSessionActive && (
          <div className="glass-panel p-4 sm:p-5 max-w-md w-full space-y-3.5 text-left">
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{disclosureText}</p>
            {!statusLoading && !voiceEnabled && (
              <p className="text-xs text-amber-300">
                Live voice is currently disabled in gateway configuration.
              </p>
            )}
            <button
              type="button"
              onClick={handleStartSession}
              disabled={!statusLoading && !voiceEnabled}
              className="w-full min-h-[44px] rounded-full px-5 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 bg-gradient-to-b from-[var(--send-top)] to-[var(--send-bottom)] text-[var(--send-ink)] shadow-md hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] transition-all"
            >
              <Sparkles size={15} />
              <span>Start Voice Session</span>
            </button>
          </div>
        )}

        {/* Active Session Controls */}
        {isSessionActive && (
          <div className="flex items-center justify-center gap-4 pt-1">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
              aria-pressed={isMuted}
              className={`w-12 h-12 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)] ${
                isMuted
                  ? 'bg-slate-700/70 border-slate-400/50 text-slate-200'
                  : 'glass-panel text-[var(--text-primary)] hover:border-[var(--border-glass-hover)]'
              }`}
              title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            >
              {isMuted ? <MicOff size={18} /> : <Mic size={18} />}
            </button>

            <button
              type="button"
              onClick={handleEndSession}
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
