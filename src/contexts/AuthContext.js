import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, configureApi } from '../lib/api';
import { clearAllDrafts } from '../lib/draft';

const STORAGE_KEY = 'app193.session';
const AuthContext = createContext(null);

/** Lê a data de expiração (em ms) do JWT; 0 quando o token é ilegível. */
function tokenExpiry(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.exp ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

function readSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (!session.token || !session.user || tokenExpiry(session.token) <= Date.now()) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

function writeSession(session) {
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* sem armazenamento: a sessão vale só até recarregar a página */
  }
}

export function AuthProvider({ children }) {
  // Lida na criação do estado: não há "piscada" da tela de login ao recarregar a página
  const [session, setSession] = useState(readSession);
  const [notice, setNotice] = useState(null);
  // Último acesso e tentativas sem sucesso desde então, mostrados uma vez depois de entrar
  const [loginInfo, setLoginInfo] = useState(null);
  const tokenRef = useRef(session ? session.token : null);
  tokenRef.current = session ? session.token : null;

  const logout = useCallback((message) => {
    writeSession(null);
    // Sair de propósito apaga os rascunhos (computador compartilhado); sessão expirada os mantém
    if (!message) clearAllDrafts();
    setSession(null);
    setLoginInfo(null);
    setNotice(message || null);
  }, []);

  useEffect(() => {
    configureApi({
      tokenProvider: () => tokenRef.current,
      onUnauthorized: () => logout('Sua sessão expirou. Entre novamente.'),
    });
  }, [logout]);

  // Encerra a sessão sozinho quando o token vence
  useEffect(() => {
    if (!session) return undefined;
    const remaining = tokenExpiry(session.token) - Date.now();
    const timer = setTimeout(() => logout('Sua sessão expirou. Entre novamente.'), Math.max(remaining, 0));
    return () => clearTimeout(timer);
  }, [session, logout]);

  const login = useCallback(async (email, password) => {
    const data = await api('/login-admin', { method: 'POST', body: { email: email.trim(), password }, auth: false });
    const next = { token: data.token, user: data.user };
    tokenRef.current = data.token;
    writeSession(next);
    setNotice(null);
    setLoginInfo(data.lastAccess || null);
    setSession(next);
    return data.user;
  }, []);

  const value = useMemo(
    () => ({
      user: session ? session.user : null,
      isAuthenticated: Boolean(session),
      isAdmin: Boolean(session && session.user.role === 'ADMIN'),
      notice,
      loginInfo,
      dismissLoginInfo: () => setLoginInfo(null),
      login,
      logout,
    }),
    [session, notice, loginInfo, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de um AuthProvider');
  return ctx;
}

export default AuthContext;
