import React, { createContext, useContext, useEffect, useState } from 'react';
import { isEmbedPath } from '../utils/embed';

export interface RouteContextType {
  path: string;
  search: string;
  isEmbedded: boolean;
  navigate: (to: string) => void;
  params: Record<string, string>;
}

const RouteContext = createContext<RouteContextType | undefined>(undefined);

export const RouterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [embeddedLocked] = useState(() => isEmbedPath(window.location.pathname || '/'));
  const [path, setPath] = useState(() =>
    embeddedLocked ? '/embed' : window.location.pathname || '/'
  );
  const [search, setSearch] = useState(() => window.location.search || '');

  useEffect(() => {
    const onPopState = () => {
      if (embeddedLocked) {
        setPath('/embed');
        setSearch(window.location.search || '');
        return;
      }
      setPath(window.location.pathname || '/');
      setSearch(window.location.search || '');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [embeddedLocked]);

  const navigate = (to: string) => {
    const targetUrl = new URL(to, window.location.origin);
    if (embeddedLocked && !isEmbedPath(targetUrl.pathname)) {
      // Prevent nested or unexpected navigation inside an embedded session from exposing standalone/login/Studio routes
      return;
    }
    const nextPath = embeddedLocked ? '/embed' : targetUrl.pathname;
    const nextSearch = targetUrl.search;
    if (nextPath === path && nextSearch === search) return;
    window.history.pushState({}, '', `${nextPath}${nextSearch}`);
    setPath(nextPath);
    setSearch(nextSearch);
  };

  // Basic parameter extraction (e.g. /chat/:id)
  const params: Record<string, string> = {};
  if (!embeddedLocked && path.startsWith('/chat/')) {
    params.id = path.replace('/chat/', '').split('/')[0];
  }

  const isEmbedded = embeddedLocked || isEmbedPath(path);

  return (
    <RouteContext.Provider value={{ path, search, isEmbedded, navigate, params }}>
      {children}
    </RouteContext.Provider>
  );
};

export const useRouter = () => {
  const context = useContext(RouteContext);
  if (!context) throw new Error('useRouter must be used within RouterProvider');
  return context;
};
