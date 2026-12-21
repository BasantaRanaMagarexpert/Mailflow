import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authService } from '../services/authService.js';

const AuthContext = createContext(null);

const ANONYMOUS = { status: 'anonymous', user: null, homePath: '/login' };

export function AuthProvider({ children }) {
  const [session, setSession] = useState({ status: 'loading', user: null, homePath: '/login' });
  const [publicConfig, setPublicConfig] = useState({ mailDomain: 'mailflow.com', mailMode: 'demo' });

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      authService.config().then((config) => !cancelled && setPublicConfig(config)).catch(() => {});
      try {
        const { user, redirectTo } = await authService.me();
        if (!cancelled) setSession({ status: 'authenticated', user, homePath: redirectTo });
      } catch {
        if (!cancelled) setSession(ANONYMOUS);
      }
    }
    bootstrap();

    const onExpired = () => setSession(ANONYMOUS);
    window.addEventListener('mailflow:session-expired', onExpired);
    return () => {
      cancelled = true;
      window.removeEventListener('mailflow:session-expired', onExpired);
    };
  }, []);

  const login = useCallback(async ({ email, password, rememberMe }) => {
    const { user, redirectTo } = await authService.login({ email, password, rememberMe });
    setSession({ status: 'authenticated', user, homePath: redirectTo });
    return redirectTo;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setSession(ANONYMOUS);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const { user, redirectTo } = await authService.me();
    setSession({ status: 'authenticated', user, homePath: redirectTo });
  }, []);

  // For hiding buttons only. The backend re-checks every permission on every request.
  const can = useCallback((permission) => session.user?.permissions.includes(permission) ?? false, [session.user]);

  const value = useMemo(
    () => ({ ...session, publicConfig, login, logout, can, refreshUser }),
    [session, publicConfig, login, logout, can, refreshUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
