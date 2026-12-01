import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  isEmbedPath,
  parseValidatedThemeParam,
  validateThemePostMessage,
  type ThemePreference,
} from '../utils/embed';

type Theme = ThemePreference;

interface ThemeContextType {
  animatedBackground: boolean;
  setAnimatedBackground: (enabled: boolean) => void;
  theme: Theme;
  effectiveTheme: 'dark' | 'light';
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

interface ThemeProviderProps {
  children: React.ReactNode;
  embedded?: boolean;
  initialTheme?: Theme | null;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({
  children,
  embedded: embeddedProp,
  initialTheme: initialThemeProp,
}) => {
  const isEmbedded =
    embeddedProp ?? (typeof window !== 'undefined' && isEmbedPath(window.location.pathname));

  const queryTheme =
    initialThemeProp ??
    (isEmbedded && typeof window !== 'undefined'
      ? parseValidatedThemeParam(window.location.search)
      : null);

  const hasExternalThemeRef = useRef<boolean>(queryTheme !== null);

  const [theme, setThemeState] = useState<Theme>(() => {
    if (queryTheme) return queryTheme;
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

  const [effectiveTheme, setEffectiveTheme] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    const root = document.documentElement;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      let isDark = true;
      if (theme === 'system') {
        isDark = mediaQuery.matches;
      } else {
        isDark = theme === 'dark';
      }

      setEffectiveTheme(isDark ? 'dark' : 'light');
      if (isDark) {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
    };

    applyTheme();

    const listener = () => {
      if (theme === 'system') applyTheme();
    };

    mediaQuery.addEventListener('change', listener);
    return () => mediaQuery.removeEventListener('change', listener);
  }, [theme]);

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

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
    if (isEmbedded && hasExternalThemeRef.current) {
      return;
    }
    try {
      localStorage.setItem('ayushlm_theme', newTheme);
    } catch {}
  };

  return (
    <ThemeContext.Provider
      value={{ theme, effectiveTheme, setTheme, animatedBackground, setAnimatedBackground }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider');
  return context;
};
