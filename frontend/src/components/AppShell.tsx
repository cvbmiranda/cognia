"use client";

import {
  Suspense,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { cn } from "cn";

import { CogniaLogo } from "@/components/CogniaLogo";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@/lib/api";
import { authService } from "@/services/auth";
import type { Usuario } from "@/types/api";

const navItems = [
  {
    href: "/painel",
    label: "Painel",
    icon: LayoutDashboard,
  },
  {
    href: "/pacientes",
    label: "Pacientes",
    icon: Users,
  },
  {
    href: "/agendamentos",
    label: "Agenda",
    icon: Calendar,
  },
];

const inputClasses =
  "h-9 rounded-[10px] border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] focus-visible:ring-0";

function AppShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { logout, isAuthenticated } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Perfil profissional
  const [perfil, setPerfil] = useState<Usuario | null>(null);
  const [modalPerfilAberto, setModalPerfilAberto] = useState(false);
  const [nomePerfil, setNomePerfil] = useState("");
  const [crpPerfil, setCrpPerfil] = useState("");
  const [areaPerfil, setAreaPerfil] = useState("");
  const [salvandoPerfil, setSalvandoPerfil] = useState(false);
  const [erroPerfil, setErroPerfil] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    let ativo = true;
    authService
      .obterPerfil()
      .then((dados) => {
        if (ativo) setPerfil(dados);
      })
      .catch(() => {
        // Silencioso; não bloqueia a navegação
      });

    return () => {
      ativo = false;
    };
  }, [isAuthenticated]);

  function abrirModalPerfil() {
    setNomePerfil(perfil?.nome ?? "");
    setCrpPerfil(perfil?.crp ?? "");
    setAreaPerfil(perfil?.area_atuacao ?? "");
    setErroPerfil(null);
    setModalPerfilAberto(true);
    setMobileMenuOpen(false);
  }

  async function handleSalvarPerfil(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErroPerfil(null);

    if (!nomePerfil.trim()) {
      setErroPerfil("O nome completo não pode ficar vazio.");
      return;
    }

    setSalvandoPerfil(true);
    try {
      const atualizado = await authService.atualizarPerfil({
        nome: nomePerfil.trim(),
        crp: crpPerfil.trim() || null,
        area_atuacao: areaPerfil.trim() || null,
      });
      setPerfil(atualizado);
      setModalPerfilAberto(false);
    } catch (error) {
      if (error instanceof ApiError) {
        setErroPerfil(error.detail);
      } else {
        setErroPerfil("Não foi possível atualizar o perfil profissional.");
      }
    } finally {
      setSalvandoPerfil(false);
    }
  }

  return (
    <ProtectedRoute>
      <div className="flex min-h-screen bg-[var(--bg)] text-[var(--text-1)]">
        {/* Overlay mobile */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/30 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Sidebar fixa (240px) */}
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0",
            mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
          )}
        >
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--border)] px-4">
            <Link
              href="/pacientes"
              className="block rounded-md outline-none focus-visible:shadow-[var(--focus-ring)]"
              onClick={() => setMobileMenuOpen(false)}
            >
              <CogniaLogo variant="horizontal" size="sm" />
            </Link>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Fechar menu"
            >
              <X className="size-4" />
            </Button>
          </div>

          <nav
            className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
            aria-label="Navegação principal"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href ||
                pathname.startsWith(`${item.href}/`) ||
                (item.href === "/pacientes" &&
                  pathname.startsWith("/evolucoes"));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    "relative flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors outline-none focus-visible:shadow-[var(--focus-ring)]",
                    isActive
                      ? "bg-[var(--primary-soft)] font-medium text-[var(--primary)] before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-[var(--primary)]"
                      : "text-[var(--text-2)] hover:bg-[var(--surface-2)] hover:text-[var(--text-1)]"
                  )}
                >
                  <Icon
                    className={cn(
                      "size-4 shrink-0",
                      isActive ? "text-[var(--primary)]" : "text-[var(--text-3)]"
                    )}
                    strokeWidth={1.75}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="space-y-2 border-t border-[var(--border)] p-3">
            <button
              type="button"
              onClick={abrirModalPerfil}
              className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left transition-colors hover:bg-[var(--surface-2)] outline-none focus-visible:shadow-[var(--focus-ring)]"
            >
              <UserRound
                className="size-4 shrink-0 text-[var(--text-3)]"
                strokeWidth={1.75}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-[var(--text-1)]">
                  {perfil?.nome || "Perfil profissional"}
                </p>
                <p className="truncate text-[11px] text-[var(--text-3)]">
                  {perfil?.crp || "Configurar CRP"}
                </p>
              </div>
            </button>

            <ThemeToggle className="w-full" />

            <button
              type="button"
              onClick={logout}
              className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-[var(--text-2)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-1)] outline-none focus-visible:shadow-[var(--focus-ring)]"
            >
              <LogOut
                className="size-4 shrink-0 text-[var(--text-3)]"
                strokeWidth={1.75}
              />
              <span>Sair</span>
            </button>
          </div>
        </aside>

        {/* Área principal */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 items-center gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 lg:hidden">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu"
            >
              <Menu className="size-5" />
            </Button>
            <CogniaLogo variant="horizontal" size="sm" />
          </header>

          <main className="flex-1 px-6 py-7 lg:px-10 lg:py-8">{children}</main>
        </div>
      </div>

      {/* Modal Perfil Profissional */}
      {modalPerfilAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-perfil-profissional"
        >
          <div className="w-full max-w-md overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
              <div>
                <h2
                  id="titulo-perfil-profissional"
                  className="font-display text-lg font-semibold text-[var(--text-1)]"
                >
                  Perfil profissional
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-3)]">
                  Dados utilizados na identificação clínica e na exportação em
                  PDF.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalPerfilAberto(false)}
                className="rounded-md p-1 text-[var(--text-3)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-1)]"
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSalvarPerfil} className="space-y-4 p-5">
              {erroPerfil && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{erroPerfil}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="perfil-nome"
                  className="text-xs font-medium text-[var(--text-2)]"
                >
                  Nome completo *
                </label>
                <Input
                  id="perfil-nome"
                  value={nomePerfil}
                  onChange={(e) => setNomePerfil(e.target.value)}
                  disabled={salvandoPerfil}
                  className={inputClasses}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="perfil-crp"
                  className="text-xs font-medium text-[var(--text-2)]"
                >
                  Registro profissional (CRP)
                </label>
                <Input
                  id="perfil-crp"
                  placeholder="Ex.: CRP 01/12345"
                  maxLength={40}
                  value={crpPerfil}
                  onChange={(e) => setCrpPerfil(e.target.value)}
                  disabled={salvandoPerfil}
                  className={inputClasses}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="perfil-area"
                  className="text-xs font-medium text-[var(--text-2)]"
                >
                  Área de atuação
                </label>
                <Input
                  id="perfil-area"
                  placeholder="Ex.: Psicologia Clínica, Psicologia (ABA)"
                  maxLength={120}
                  value={areaPerfil}
                  onChange={(e) => setAreaPerfil(e.target.value)}
                  disabled={salvandoPerfil}
                  className={inputClasses}
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setModalPerfilAberto(false)}
                  disabled={salvandoPerfil}
                  className="rounded-[10px]"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={salvandoPerfil}
                  className="rounded-[10px]"
                >
                  {salvandoPerfil ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    "Salvar perfil"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </ProtectedRoute>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg)]">
          <div className="flex items-center gap-2 text-sm text-[var(--text-3)]">
            <Loader2 className="size-4 animate-spin" />
            <span>Carregando...</span>
          </div>
        </div>
      }
    >
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}
