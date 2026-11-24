import React, { createContext, useContext, useEffect, useState } from 'react';

export interface RouteContextType {
  path: string;
  navigate: (to: string) => void;
  params: Record<string, string>;
}

const RouteContext = createContext<RouteContextType | undefined>(undefined);

export const RouterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [path, setPath] = useState(window.location.pathname || '/');

  useEffect(() => {
    const onPopState = () => {
      setPath(window.location.pathname || '/');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (to: string) => {
    if (to === path) return;
    window.history.pushState({}, '', to);
    setPath(to);
  };

  // Basic parameter extraction (e.g. /chat/:id)
  const params: Record<string, string> = {};
  if (path.startsWith('/chat/')) {
    params.id = path.replace('/chat/', '').split('/')[0];
  }

  return (
    <RouteContext.Provider value={{ path, navigate, params }}>
      {children}
    </RouteContext.Provider>
  );
};

export const useRouter = () => {
  const context = useContext(RouteContext);
  if (!context) throw new Error('useRouter must be used within RouterProvider');
  return context;
};
