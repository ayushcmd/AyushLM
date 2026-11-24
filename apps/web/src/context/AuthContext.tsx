import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';
import type { AuthState, OwnerUser } from '../types';

interface AuthContextType extends AuthState {
  login: (password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authState, setAuthState] = useState<AuthState>({
    authenticated: false,
    user: null,
    callerType: 'public',
    scopes: ['public:read'],
    isLoading: true,
  });

  const refreshSession = async () => {
    try {
      const data = await api.getSession();
      setAuthState({
        authenticated: data.authenticated,
        user: data.user as OwnerUser | null,
        callerType: data.authenticated ? 'owner' : 'public',
        scopes: data.scopes || ['public:read'],
        isLoading: false,
      });
    } catch {
      setAuthState({
        authenticated: false,
        user: null,
        callerType: 'public',
        scopes: ['public:read'],
        isLoading: false,
      });
    }
  };

  useEffect(() => {
    refreshSession();
  }, []);

  const login = async (password: string) => {
    const res = await api.login(password);
    setAuthState({
      authenticated: true,
      user: res.user,
      callerType: 'owner',
      scopes: ['admin:write', 'private:read', 'public:read'],
      isLoading: false,
    });
  };

  const logout = async () => {
    await api.logout();
    setAuthState({
      authenticated: false,
      user: null,
      callerType: 'public',
      scopes: ['public:read'],
      isLoading: false,
    });
  };

  return (
    <AuthContext.Provider value={{ ...authState, login, logout, refreshSession }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
