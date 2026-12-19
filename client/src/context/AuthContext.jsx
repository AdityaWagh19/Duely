import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchMe, login as loginRequest, register as registerRequest, updateMe } from '../api/auth.api';
import { TOKEN_KEY } from '../api/client';

const AuthContext = createContext(null);

function readToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* Storage can be unavailable in private modes; the session stays in memory. */
  }
}

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => readToken());
  const [status, setStatus] = useState(() => (readToken() ? 'loading' : 'anonymous'));

  const clearSession = useCallback(() => {
    writeToken(null);
    setToken(null);
    setUser(null);
    setStatus('anonymous');
  }, []);

  const bootstrap = useCallback(async () => {
    const stored = readToken();
    if (!stored) {
      setToken(null);
      setUser(null);
      setStatus('anonymous');
      return;
    }
    setStatus('loading');
    try {
      const me = await fetchMe();
      setToken(stored);
      setUser(me);
      setStatus('authenticated');
    } catch {
      clearSession();
    }
  }, [clearSession]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearSession();
      navigate('/login', { replace: true });
    };
    window.addEventListener('duely:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('duely:unauthorized', handleUnauthorized);
  }, [clearSession, navigate]);

  const login = useCallback(async (credentials) => {
    const result = await loginRequest(credentials);
    writeToken(result.token);
    setToken(result.token);
    setUser(result.user);
    setStatus('authenticated');
    return result.user;
  }, []);

  const register = useCallback(async (payload) => {
    const result = await registerRequest(payload);
    writeToken(result.token);
    setToken(result.token);
    setUser(result.user);
    setStatus('authenticated');
    return result.user;
  }, []);

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const updateUser = useCallback(async (payload) => {
    const updated = await updateMe(payload);
    setUser(updated);
    return updated;
  }, []);

  const value = useMemo(
    () => ({ user, token, status, login, register, logout, updateUser, bootstrap }),
    [user, token, status, login, register, logout, updateUser, bootstrap],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
