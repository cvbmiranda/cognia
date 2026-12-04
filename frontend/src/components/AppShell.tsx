"use client";

import { Suspense, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calendar,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  User,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { cn } from "cn";

import { CogniaLogo } from "@/components/CogniaLogo";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";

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
  {
    href: "/perfil",
    label: "Perfil",
    icon: User,
  },
];

function AppShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { logout, user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
            <Link
              href="/perfil"
              onClick={() => setMobileMenuOpen(false)}
              className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left transition-colors hover:bg-[var(--surface-2)] outline-none focus-visible:shadow-[var(--focus-ring)]"
            >
              <UserRound
                className="size-4 shrink-0 text-[var(--text-3)]"
                strokeWidth={1.75}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-[var(--text-1)]">
                  {user?.nome || "Perfil profissional"}
                </p>
                <p className="truncate text-[11px] text-[var(--text-3)]">
                  {user?.crp || "Configurar CRP"}
                </p>
              </div>
            </Link>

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
