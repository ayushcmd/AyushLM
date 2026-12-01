import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  isEmbedPath,
  isLightEmbedPalette,
  normalizeEmbedTheme,
  parseValidatedThemeParam,
  resolveEmbedPalette,
  validateThemePostMessage,
  type EmbedPaletteId,
  type EmbedThemeId,
  type ThemePreference,
} from '../utils/embed';

type Theme = ThemePreference;

interface ThemeContextType {
  animatedBackground: boolean;
  setAnimatedBackground: (enabled: boolean) => void;
  theme: EmbedThemeId;
  effectiveTheme: 'dark' | 'light';
  embedPalette: EmbedPaletteId;
  setTheme: (theme: EmbedThemeId) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

interface ThemeProviderProps {
  children: React.ReactNode;
  embedded?: boolean;
  initialTheme?: EmbedThemeId | Theme | null;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({
  children,
  embedded: embeddedProp,
  initialTheme: initialThemeProp,
}) => {
  const isEmbedded =
    embeddedProp ?? (typeof window !== 'undefined' && isEmbedPath(window.location.pathname));

  const queryTheme =
    (initialThemeProp ? normalizeEmbedTheme(initialThemeProp) : null) ??
    (isEmbedded && typeof window !== 'undefined'
      ? parseValidatedThemeParam(window.location.search)
      : null);

  const hasExternalThemeRef = useRef<boolean>(queryTheme !== null);

  const [theme, setThemeState] = useState<EmbedThemeId>(() => {
    if (queryTheme) return queryTheme;
    if (isEmbedded) return 'dark';
    try {
      const saved = localStorage.getItem('ayushlm_theme') as Theme;
      if (saved === 'dark' || saved === 'light' || saved === 'system') return saved;
    } catch {}
    return 'dark'; // Default first-visit: Blue Glass Dark
  });

  const [animatedBackground, setBackgroundState] = useState(() => {
    try {
      return localStorage.getItem('ayushlm_animated_background') !== 'false';
    } catch {
      return true;
    }
  });
  const setAnimatedBackground = (enabled: boolean) => {
    setBackgroundState(enabled);
    try {
      localStorage.setItem('ayushlm_animated_background', String(enabled));
    } catch {}
  };

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPrefersDark(mediaQuery.matches);

    const listener = (e: MediaQueryListEvent) => {
      setSystemPrefersDark(e.matches);
    };

    mediaQuery.addEventListener('change', listener);
    return () => mediaQuery.removeEventListener('change', listener);
  }, []);

  const embedPalette: EmbedPaletteId = isEmbedded
    ? resolveEmbedPalette(theme, systemPrefersDark)
    : theme === 'light' || (theme === 'system' && !systemPrefersDark)
      ? 'light'
      : 'dark';

  const effectiveTheme: 'dark' | 'light' = isEmbedded
    ? isLightEmbedPalette(embedPalette)
      ? 'light'
      : 'dark'
    : theme === 'system'
      ? systemPrefersDark
        ? 'dark'
        : 'light'
      : theme === 'light'
        ? 'light'
        : 'dark';

  useEffect(() => {
    const root = document.documentElement;
    if (effectiveTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    if (isEmbedded) {
      root.setAttribute('data-embed-palette', embedPalette);
      root.setAttribute('data-embed-theme', theme);
    } else {
      root.removeAttribute('data-embed-palette');
      root.removeAttribute('data-embed-theme');
    }

    return () => {
      if (isEmbedded) {
        root.removeAttribute('data-embed-palette');
        root.removeAttribute('data-embed-theme');
      }
    };
  }, [effectiveTheme, embedPalette, isEmbedded, theme]);

  // Validated postMessage theme synchronization (active only in embedded mode)
  useEffect(() => {
    if (!isEmbedded || typeof window === 'undefined') return;

    const handleMessage = (event: MessageEvent) => {
      const validated = validateThemePostMessage(event, window.parent ?? null);
      if (validated) {
        hasExternalThemeRef.current = true;
        setThemeState(validated);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [isEmbedded]);

  const setTheme = (newTheme: EmbedThemeId) => {
    const normalized = normalizeEmbedTheme(newTheme);
    if (!normalized) return;
    setThemeState(normalized);
    if (isEmbedded && hasExternalThemeRef.current) {
      return;
    }
    if (isEmbedded) return;
    try {
      localStorage.setItem('ayushlm_theme', normalized);
    } catch {}
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        effectiveTheme,
        embedPalette,
        setTheme,
        animatedBackground,
        setAnimatedBackground,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useOptionalTheme = () => useContext(ThemeContext);

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider');
  return context;
};
