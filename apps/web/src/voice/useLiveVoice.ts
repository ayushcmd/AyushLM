import { useCallback, useEffect, useRef, useState } from 'react';
import { api, publicApi } from '../api/client';
import type { VoiceStatusResponse } from '../types';
import { LiveVoiceAudioEngine, isVoiceAudioSupported } from './audioEngine';
import type { VoiceSessionState } from '../components/voice/VoiceOrb';

export const DEFAULT_VOICE_DISCLOSURE =
  'AyushLM Live uses Google Gemini Free Tier to process your voice and relevant public knowledge. Under Google Free Tier terms, submitted audio and context may be used by Google to improve its products. Please avoid sharing sensitive or private information.';

export const VOICE_STATE_LABELS: Record<VoiceSessionState, string> = {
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

export interface MappedMicError {
  message: string;
  isPermissionOrEmbedBlocked: boolean;
  isDenied: boolean;
}

export function mapMicrophoneError(err: unknown, embedded = false): MappedMicError {
  const name = (err as any)?.name || '';
  const msg = (err as any)?.message || '';
  if (msg === 'INSECURE_CONTEXT') {
    return {
      message: 'Live voice requires a secure HTTPS connection for microphone access.',
      isPermissionOrEmbedBlocked: true,
      isDenied: true,
    };
  }
  if (msg === 'UNSUPPORTED_BROWSER') {
    return {
      message: embedded
        ? 'Your browser or embedded iframe permissions do not support real-time microphone capture here.'
        : 'Your browser does not support real-time microphone audio capture.',
      isPermissionOrEmbedBlocked: true,
      isDenied: true,
    };
  }
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return {
      message: embedded
        ? 'Microphone access was blocked in this embedded view. Check browser site permissions or open Full AyushLM in a new tab.'
        : 'Microphone access was denied. Please allow microphone permissions in your browser and try again.',
      isPermissionOrEmbedBlocked: true,
      isDenied: true,
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      message: 'No microphone was detected on this device.',
      isPermissionOrEmbedBlocked: false,
      isDenied: false,
    };
  }
  return {
    message: 'Unable to access your microphone. Please check your audio device settings.',
    isPermissionOrEmbedBlocked: false,
    isDenied: false,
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

export interface UseLiveVoiceOptions {
  embedded?: boolean;
  deferStatusFetch?: boolean;
  onBeforeVoiceStart?: () => void;
  onVoiceActivityInterruptText?: () => void;
  onIntroCompleted?: () => void;
  onPermissionDenied?: (mapped: MappedMicError) => void;
  onSessionEnded?: (reason?: string) => void;
}

export interface StartVoiceOptions {
  triggerIntro?: boolean;
}

export function useLiveVoice(options: UseLiveVoiceOptions = {}) {
  const {
    embedded = false,
    deferStatusFetch = false,
    onBeforeVoiceStart,
    onVoiceActivityInterruptText,
    onIntroCompleted,
    onPermissionDenied,
    onSessionEnded,
  } = options;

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
  const textTurnActiveRef = useRef(false);
  const suppressVoiceTurnRef = useRef(false);
  const hasPendingVoiceTurnRef = useRef(false);
  const introPendingPlaybackRef = useRef(false);
  const sessionStateRef = useRef<VoiceSessionState>('idle');
  const sessionGenRef = useRef(0);
  const isStartingRef = useRef(false);

  const onBeforeVoiceStartRef = useRef(onBeforeVoiceStart);
  const onVoiceActivityInterruptTextRef = useRef(onVoiceActivityInterruptText);
  const onIntroCompletedRef = useRef(onIntroCompleted);
  const onPermissionDeniedRef = useRef(onPermissionDenied);
  const onSessionEndedRef = useRef(onSessionEnded);

  onBeforeVoiceStartRef.current = onBeforeVoiceStart;
  onVoiceActivityInterruptTextRef.current = onVoiceActivityInterruptText;
  onIntroCompletedRef.current = onIntroCompleted;
  onPermissionDeniedRef.current = onPermissionDenied;
  onSessionEndedRef.current = onSessionEnded;

  mutedRef.current = isMuted;
  sessionStateRef.current = sessionState;

  const cleanupSession = useCallback((nextState: VoiceSessionState = 'disconnected') => {
    sessionGenRef.current += 1;
    isStartingRef.current = false;
    suppressVoiceTurnRef.current = false;
    hasPendingVoiceTurnRef.current = false;
    introPendingPlaybackRef.current = false;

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
    if (!deferStatusFetch) {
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
    } else {
      setStatusLoading(false);
    }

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
  }, [cleanupSession, deferStatusFetch, voiceApi]);

  const startOutputMeter = useCallback((expectedGen: number) => {
    if (levelRafRef.current) cancelAnimationFrame(levelRafRef.current);
    const poll = () => {
      if (!isMountedRef.current || expectedGen !== sessionGenRef.current || !engineRef.current) {
        levelRafRef.current = 0;
        return;
      }
      if (engineRef.current.isPlaying()) {
        setAudioLevel(engineRef.current.getOutputLevel());
      }
      levelRafRef.current = requestAnimationFrame(poll);
    };
    levelRafRef.current = requestAnimationFrame(poll);
  }, []);

  const startSession = useCallback(
    async (startOpts: StartVoiceOptions = {}): Promise<boolean> => {
      // Prevent duplicate concurrent startup attempts or opening a second active WebSocket
      if (isStartingRef.current || wsRef.current) {
        return false;
      }

      if (engineRef.current) {
        engineRef.current.dispose();
        engineRef.current = null;
      }

      const myGen = ++sessionGenRef.current;
      isStartingRef.current = true;

      setErrorMessage(null);
      setShowFullAppFallback(false);
      setNoticeMessage(null);
      setCaptionText(null);
      suppressVoiceTurnRef.current = false;
      hasPendingVoiceTurnRef.current = false;
      introPendingPlaybackRef.current = false;

      if (typeof window !== 'undefined' && window.isSecureContext === false) {
        isStartingRef.current = false;
        const mapped = mapMicrophoneError(new Error('INSECURE_CONTEXT'), embedded);
        setSessionState('error');
        setErrorMessage(mapped.message);
        setShowFullAppFallback(embedded && mapped.isPermissionOrEmbedBlocked);
        onPermissionDeniedRef.current?.(mapped);
        return false;
      }

      if (!isVoiceAudioSupported()) {
        isStartingRef.current = false;
        const mapped = mapMicrophoneError(new Error('UNSUPPORTED_BROWSER'), embedded);
        setSessionState('error');
        setErrorMessage(mapped.message);
        setShowFullAppFallback(embedded && mapped.isPermissionOrEmbedBlocked);
        onPermissionDeniedRef.current?.(mapped);
        return false;
      }

      if (statusInfo && !statusInfo.enabled) {
        isStartingRef.current = false;
        setSessionState('error');
        setErrorMessage('AyushLM Live voice is currently disabled by the owner.');
        return false;
      }

      const engine = new LiveVoiceAudioEngine({
        onAudioChunk: (base64) => {
          if (
            myGen !== sessionGenRef.current ||
            wsRef.current?.readyState !== WebSocket.OPEN ||
            textTurnActiveRef.current ||
            mutedRef.current
          ) {
            return;
          }
          hasPendingVoiceTurnRef.current = true;
          wsRef.current.send(JSON.stringify({ type: 'audio', data: base64 }));
        },
        onInputLevel: (lvl) => {
          if (
            isMountedRef.current &&
            myGen === sessionGenRef.current &&
            !engine.isPlaying() &&
            !mutedRef.current &&
            !textTurnActiveRef.current
          ) {
            setAudioLevel(lvl);
          }
        },
        onOutputStateChange: (playing) => {
          if (!isMountedRef.current || myGen !== sessionGenRef.current) return;
          if (playing) {
            setSessionState('speaking');
          } else {
            setSessionState(mutedRef.current ? 'muted' : 'listening');
            setAudioLevel(0);
          }
        },
      });
      engineRef.current = engine;
      // Unlock browser AudioContext synchronously within the user interaction gesture
      engine.preparePlayback();

      if (deferStatusFetch && !statusInfo) {
        try {
          const freshStatus = await voiceApi.getVoiceStatus();
          if (!isMountedRef.current || myGen !== sessionGenRef.current) {
            engine.dispose();
            if (engineRef.current === engine) engineRef.current = null;
            return false;
          }
          setStatusInfo(freshStatus);
          if (freshStatus.model) setActiveModel(freshStatus.model);
          if (!freshStatus.enabled) {
            cleanupSession('error');
            setErrorMessage('AyushLM Live voice is currently disabled by the owner.');
            return false;
          }
        } catch {
          if (!isMountedRef.current || myGen !== sessionGenRef.current) {
            engine.dispose();
            if (engineRef.current === engine) engineRef.current = null;
            return false;
          }
          // Proceed if status probe is unavailable in offline/mocked tests; WS handshake enforces server eligibility
        }
      }

      onBeforeVoiceStartRef.current?.();
      setSessionState('requesting_permission');

      try {
        await engine.startCapture();
      } catch (err) {
        if (!isMountedRef.current || myGen !== sessionGenRef.current) {
          engine.dispose();
          if (engineRef.current === engine) engineRef.current = null;
          return false;
        }
        cleanupSession('error');
        const mapped = mapMicrophoneError(err, embedded);
        setErrorMessage(mapped.message);
        setShowFullAppFallback(embedded && mapped.isPermissionOrEmbedBlocked);
        onPermissionDeniedRef.current?.(mapped);
        return false;
      }

      // Check cancellation after getUserMedia/capture resolves; release any acquired mic tracks
      if (!isMountedRef.current || myGen !== sessionGenRef.current) {
        engine.dispose();
        if (engineRef.current === engine) engineRef.current = null;
        return false;
      }

      setSessionState('connecting');
      const ws = new WebSocket(voiceApi.getVoiceWsUrl());
      wsRef.current = ws;
      isStartingRef.current = false;

      ws.onopen = () => {
        if (!isMountedRef.current || myGen !== sessionGenRef.current || wsRef.current !== ws) {
          try {
            ws.close(1000, 'stale_session');
          } catch {}
          return;
        }
        startOutputMeter(myGen);
      };

      ws.onmessage = (event) => {
        if (!isMountedRef.current || myGen !== sessionGenRef.current || wsRef.current !== ws) {
          return;
        }
        let msg: any;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }

        if (msg.type === 'session_ready') {
          if (msg.model) setActiveModel(msg.model);
          setSessionState(mutedRef.current ? 'muted' : 'listening');
          if (startOpts.triggerIntro) {
            try {
              introPendingPlaybackRef.current = true;
              hasPendingVoiceTurnRef.current = true;
              ws.send(JSON.stringify({ type: 'intro' }));
            } catch {
              introPendingPlaybackRef.current = false;
            }
          }
          return;
        }

        if (msg.type === 'tool_status') {
          hasPendingVoiceTurnRef.current = true;
          if (msg.status === 'searching' && !engine.isPlaying() && !suppressVoiceTurnRef.current) {
            setSessionState('processing');
          }
          return;
        }

        if (msg.type === 'audio' && typeof msg.data === 'string') {
          hasPendingVoiceTurnRef.current = true;
          if (suppressVoiceTurnRef.current || textTurnActiveRef.current) {
            return;
          }
          const played = engine.enqueueOutputAudio(msg.data);
          if (played && introPendingPlaybackRef.current) {
            introPendingPlaybackRef.current = false;
            onIntroCompletedRef.current?.();
          }
          return;
        }

        if (msg.type === 'interrupted') {
          hasPendingVoiceTurnRef.current = false;
          suppressVoiceTurnRef.current = false;
          introPendingPlaybackRef.current = false;
          engine.clearPlaybackQueue();
          setSessionState(mutedRef.current ? 'muted' : 'listening');
          return;
        }

        if (msg.type === 'transcript' && typeof msg.text === 'string') {
          if (msg.role === 'user') {
            hasPendingVoiceTurnRef.current = true;
            if (textTurnActiveRef.current) {
              onVoiceActivityInterruptTextRef.current?.();
            }
          } else if (suppressVoiceTurnRef.current || textTurnActiveRef.current) {
            return;
          }
          setCaptionText({
            role: msg.role === 'user' ? 'user' : 'assistant',
            text: msg.text,
          });
          return;
        }

        if (msg.type === 'turn_complete') {
          hasPendingVoiceTurnRef.current = false;
          suppressVoiceTurnRef.current = false;
          introPendingPlaybackRef.current = false;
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
          onSessionEndedRef.current?.(msg.reason);
        }
      };

      ws.onerror = () => {
        if (!isMountedRef.current || myGen !== sessionGenRef.current || wsRef.current !== ws) {
          return;
        }
        setErrorMessage('Could not establish a live voice connection. Please try again.');
        cleanupSession('error');
      };

      ws.onclose = (ev) => {
        if (!isMountedRef.current || myGen !== sessionGenRef.current || wsRef.current !== ws) {
          return;
        }
        if (ev.code !== 1000 && ev.code !== 1001) {
          setErrorMessage('Voice connection closed unexpectedly.');
          cleanupSession('error');
        } else {
          cleanupSession('disconnected');
          onSessionEndedRef.current?.('closed');
        }
      };

      return true;
    },
    [cleanupSession, deferStatusFetch, embedded, startOutputMeter, statusInfo, voiceApi]
  );

  const toggleMute = useCallback(() => {
    if (!engineRef.current) return;
    const nextMuted = !mutedRef.current;
    if (!nextMuted && textTurnActiveRef.current) {
      onVoiceActivityInterruptTextRef.current?.();
    }
    setIsMuted(nextMuted);
    engineRef.current.setMuted(nextMuted);
    if (!engineRef.current.isPlaying()) {
      setSessionState(nextMuted ? 'muted' : 'listening');
    }
  }, []);

  const endSession = useCallback(() => {
    setNoticeMessage('Voice session ended.');
    cleanupSession('idle');
    onSessionEndedRef.current?.('user_ended');
  }, [cleanupSession]);

  const interruptForTextTurn = useCallback(() => {
    textTurnActiveRef.current = true;
    const state = sessionStateRef.current;
    if (
      hasPendingVoiceTurnRef.current ||
      engineRef.current?.isPlaying() ||
      state === 'speaking' ||
      state === 'processing'
    ) {
      suppressVoiceTurnRef.current = true;
      introPendingPlaybackRef.current = false;
      engineRef.current?.clearPlaybackQueue();
    }
    if (isMountedRef.current) {
      setAudioLevel(0);
    }
  }, []);

  const setTextStreamingActive = useCallback((active: boolean) => {
    textTurnActiveRef.current = active;
    // Do NOT clear suppressVoiceTurnRef here; interrupted voice audio stays suppressed
    // until turn_complete or interrupted confirms the old voice turn has ended.
  }, []);

  const clearError = useCallback(() => {
    setErrorMessage(null);
    setShowFullAppFallback(false);
    setNoticeMessage(null);
  }, []);

  const isSessionActive =
    sessionState === 'requesting_permission' ||
    sessionState === 'connecting' ||
    sessionState === 'listening' ||
    sessionState === 'processing' ||
    sessionState === 'speaking' ||
    sessionState === 'muted';

  return {
    statusInfo,
    statusLoading,
    sessionState,
    isSessionActive,
    errorMessage,
    showFullAppFallback,
    noticeMessage,
    isMuted,
    audioLevel,
    showCaptions,
    setShowCaptions,
    captionText,
    activeModel,
    disclosureText: statusInfo?.disclosure || DEFAULT_VOICE_DISCLOSURE,
    voiceEnabled: statusInfo?.enabled ?? true,
    startSession,
    toggleMute,
    endSession,
    cleanupSession,
    interruptForTextTurn,
    setTextStreamingActive,
    clearError,
  };
}

export type LiveVoiceController = ReturnType<typeof useLiveVoice>;
