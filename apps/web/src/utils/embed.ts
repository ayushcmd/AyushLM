export const FULL_APP_URL = 'https://ayushlm.pages.dev';

export const APPROVED_EMBED_PARENT_ORIGINS = [
  'https://www.ayushcmd.me',
  'https://ayushcmd.me',
] as const;

export const EMBED_VOICE_DECISION_KEY = 'ayushlm_embed_voice_decision';
export const EMBED_INTRO_PLAYED_KEY = 'ayushlm_embed_intro_played';

export type EmbedVoiceDecision = 'enabled' | 'declined';

export function getEmbedVoiceDecision(): EmbedVoiceDecision | null {
  try {
    const val = window.sessionStorage.getItem(EMBED_VOICE_DECISION_KEY);
    if (val === 'enabled' || val === 'declined') return val;
  } catch {
    // Restricted iframe sessionStorage
  }
  return null;
}

export function setEmbedVoiceDecision(decision: EmbedVoiceDecision): void {
  try {
    window.sessionStorage.setItem(EMBED_VOICE_DECISION_KEY, decision);
  } catch {
    // Ignore storage denial in restricted iframes
  }
}

export function hasPlayedEmbedIntro(): boolean {
  try {
    return window.sessionStorage.getItem(EMBED_INTRO_PLAYED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markEmbedIntroPlayed(): void {
  try {
    window.sessionStorage.setItem(EMBED_INTRO_PLAYED_KEY, '1');
  } catch {
    // Ignore storage denial in restricted iframes
  }
}

export type ThemePreference = 'dark' | 'light' | 'system';

export function isEmbedPath(pathname: string): boolean {
  return pathname === '/embed' || pathname === '/embed/';
}

export function parseValidatedThemeParam(search: string): ThemePreference | null {
  try {
    const value = new URLSearchParams(search).get('theme');
    if (value === 'dark' || value === 'light' || value === 'system') {
      return value;
    }
  } catch {
    // Ignore malformed query string
  }
  return null;
}

function isLocalLoopbackRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1';
}

export function isApprovedParentOrigin(origin: string): boolean {
  if (!origin) return false;
  if ((APPROVED_EMBED_PARENT_ORIGINS as readonly string[]).includes(origin)) {
    return true;
  }
  if (isLocalLoopbackRuntime()) {
    try {
      const parsed = new URL(origin);
      return (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
        parsed.origin === origin
      );
    } catch {
      return false;
    }
  }
  return false;
}

export function validateThemePostMessage(
  event: Pick<MessageEvent, 'origin' | 'source' | 'data'>,
  expectedSource: Window | null
): ThemePreference | null {
  if (!event || typeof event.origin !== 'string' || !isApprovedParentOrigin(event.origin)) {
    return null;
  }
  if (!expectedSource || event.source !== expectedSource) {
    return null;
  }
  const data = event.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return null;
  }
  if ((data as Record<string, unknown>).type !== 'ayushlm:theme') {
    return null;
  }
  const theme = (data as Record<string, unknown>).theme;
  if (theme === 'dark' || theme === 'light' || theme === 'system') {
    return theme;
  }
  return null;
}
