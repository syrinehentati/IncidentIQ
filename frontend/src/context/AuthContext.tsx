import React, { createContext, useContext, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getMe, logout as apiLogout } from '../services/api';
import { User } from '../types';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAdmin: boolean;
  /** Call after a successful login with the returned user. */
  signedIn: (user: User) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  isLoading: true,
  isAdmin: false,
  signedIn: () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { data: user = null, isLoading } = useQuery({
    queryKey: ['me'],
    queryFn: getMe,
    retry: false,
    staleTime: Infinity,
  });

  /**
   * Switches the signed-in user. Data cached for the previous user is dropped,
   * but the ['me'] query is updated in place rather than cleared: this
   * provider is subscribed to it, and clearing it would orphan that
   * subscription so the UI never noticed the change.
   */
  const switchUser = React.useCallback(
    (next: User | null) => {
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
      queryClient.setQueryData(['me'], next);
    },
    [queryClient]
  );

  // Any 401 from the API (expired session, deleted account) signs the user out.
  useEffect(() => {
    const onUnauthorized = () => switchUser(null);
    window.addEventListener('app:unauthorized', onUnauthorized);
    return () => window.removeEventListener('app:unauthorized', onUnauthorized);
  }, [switchUser]);

  const value: AuthContextType = {
    user,
    isLoading,
    isAdmin: user?.role === 'admin',
    signedIn: (u) => switchUser(u),
    signOut: async () => {
      try {
        await apiLogout();
      } finally {
        switchUser(null);
      }
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
