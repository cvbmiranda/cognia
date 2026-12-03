"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";

import { getStoredToken } from "@/lib/api";
import { AUTH_CHANGE_EVENT, authService } from "@/services/auth";
import type { LoginResponse, Usuario } from "@/types/api";

interface AuthContextValue {
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, senha: string) => Promise<LoginResponse>;
  cadastrar: (nome: string, email: string, senha: string) => Promise<Usuario>;
  logout: () => void;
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
    authService.logout();
    router.replace("/login");
  }, [router]);

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      isAuthenticated: Boolean(token),
      isLoading: !isHydrated,
      login,
      cadastrar,
      logout,
    }),
    [token, isHydrated, login, cadastrar, logout]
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
