import { createContext, useContext, useEffect, useState } from 'react';
import { api, token } from './api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!token.get());

  useEffect(() => {
    const expire = () => setUser(null);
    window.addEventListener('session-expired', expire);
    if (token.get()) api.me().then(setUser).catch(() => {}).finally(() => setReady(true));
    return () => window.removeEventListener('session-expired', expire);
  }, []);

  const login = async (email, password) => {
    const result = await api.login(email, password);
    token.set(result.token);
    setUser(result.employee);
  };
  const logout = () => {
    token.clear();
    setUser(null);
  };
  const isManager = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  return <AuthContext value={{ user, ready, isManager, isAdmin: user?.role === 'ADMIN', login, logout }}>{children}</AuthContext>;
}
