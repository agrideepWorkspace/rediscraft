import React, { createContext, useContext, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, setInMemoryToken } from '../services/apiClient';
import type { AuthResponse, UserProfile } from '../types/api';

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (fullName: string, email: string, password: string, acceptedTerms: boolean) => Promise<UserProfile>;
  claimAdmin: (fullName: string, email: string, password: string) => Promise<UserProfile>;
  loginDemoCustomer: () => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();

  const { data: user = null, isLoading } = useQuery<UserProfile | null>({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      try {
        return await apiFetch<UserProfile>('/api/v1/auth/me');
      } catch {
        return null;
      }
    },
    staleTime: 60_000,
    retry: false,
  });

  const handleAuthSuccess = useCallback(
    (resp: AuthResponse) => {
      if (resp.token) setInMemoryToken(resp.token);
      queryClient.setQueryData(['auth', 'me'], resp.user);
      return resp.user;
    },
    [queryClient]
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const resp = await apiFetch<AuthResponse>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      return handleAuthSuccess(resp);
    },
    [handleAuthSuccess]
  );

  const register = useCallback(
    async (fullName: string, email: string, password: string, acceptedTerms: boolean) => {
      const resp = await apiFetch<AuthResponse>('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify({ fullName, email, password, acceptedTerms }),
      });
      return handleAuthSuccess(resp);
    },
    [handleAuthSuccess]
  );

  const claimAdmin = useCallback(
    async (fullName: string, email: string, password: string) => {
      const resp = await apiFetch<AuthResponse>('/api/v1/auth/admin-claim', {
        method: 'POST',
        body: JSON.stringify({ fullName, email, password }),
      });
      return handleAuthSuccess(resp);
    },
    [handleAuthSuccess]
  );

  const loginDemoCustomer = useCallback(async () => {
    const resp = await apiFetch<AuthResponse>('/api/v1/auth/demo-customer', { method: 'POST' });
    return handleAuthSuccess(resp);
  }, [handleAuthSuccess]);

  const logout = useCallback(async () => {
    await apiFetch<void>('/api/v1/auth/logout', { method: 'POST' });
    setInMemoryToken(null);
    queryClient.setQueryData(['auth', 'me'], null);
    queryClient.invalidateQueries({ queryKey: ['bookings'] });
  }, [queryClient]);

  const refreshUser = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{ user, isLoading, login, register, claimAdmin, loginDemoCustomer, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
