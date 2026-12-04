"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";

import { getStoredToken } from "@/lib/api";
import { AUTH_CHANGE_EVENT, authService } from "@/services/auth";
import type { LoginResponse, Usuario } from "@/types/api";

interface AuthContextValue {
  token: string | null;
  user: Usuario | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, senha: string) => Promise<LoginResponse>;
  cadastrar: (nome: string, email: string, senha: string) => Promise<Usuario>;
  logout: () => void;
  setUser: (usuario: Usuario | null) => void;
  recarregarUsuario: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function subscribeToken(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  window.addEventListener("storage", callback);
  window.addEventListener(AUTH_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(AUTH_CHANGE_EVENT, callback);
  };
}

function subscribeHydration(): () => void {
  return () => {};
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [perfilCarregado, setPerfilCarregado] = useState<Usuario | null>(null);

  const isHydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false
  );

  const token = useSyncExternalStore(
    subscribeToken,
    getStoredToken,
    () => null
  );

  useEffect(() => {
    if (!token) return;
    let ativo = true;
    authService
      .obterPerfil()
      .then((dados) => {
        if (ativo) setPerfilCarregado(dados);
      })
      .catch(() => {
        // Silencioso; 401 já é tratado no cliente HTTP
      });

    return () => {
      ativo = false;
    };
  }, [token]);

  const user = token ? perfilCarregado : null;

  const setUser = useCallback((usuario: Usuario | null) => {
    setPerfilCarregado(usuario);
  }, []);

  const recarregarUsuario = useCallback(async () => {
    if (!token) return;
    const dados = await authService.obterPerfil();
    setPerfilCarregado(dados);
  }, [token]);

  const login = useCallback(async (email: string, senha: string) => {
    return authService.login(email, senha);
  }, []);

  const cadastrar = useCallback(
    async (nome: string, email: string, senha: string) => {
      return authService.cadastrar(nome, email, senha);
    },
    []
  );

  const logout = useCallback(() => {
    setPerfilCarregado(null);
    authService.logout();
    router.replace("/login");
  }, [router]);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      isAuthenticated: Boolean(token),
      isLoading: !isHydrated,
      login,
      cadastrar,
      logout,
      setUser,
      recarregarUsuario,
    }),
    [
      token,
      user,
      isHydrated,
      login,
      cadastrar,
      logout,
      setUser,
      recarregarUsuario,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth deve ser utilizado dentro de um AuthProvider.");
  }
  return context;
}
