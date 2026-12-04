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
  Users,
  X,
} from "lucide-react";
import { cn } from "cn";

import { ProtectedRoute } from "@/components/ProtectedRoute";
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
];

function AppShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <ProtectedRoute>
      <div className="flex min-h-screen bg-[#F7F7F5] text-[#18181B]">
        {/* Overlay mobile */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-30 bg-[#18181B]/20 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Sidebar fixa (240px) */}
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col border-r border-[#E5E5E0] bg-white transition-transform duration-200 lg:static lg:translate-x-0",
            mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
          )}
        >
          <div className="flex h-16 items-center justify-between border-b border-[#E5E5E0] px-5">
            <Link
              href="/pacientes"
              className="block"
              onClick={() => setMobileMenuOpen(false)}
            >
              <p className="font-serif text-lg font-semibold leading-tight tracking-tight text-[#18181B]">
                CognIA
              </p>
              <p className="text-[11px] font-medium tracking-wide text-[#71717A]">
                Prontuário Clínico
              </p>
            </Link>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="text-[#52525B] lg:hidden"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Fechar menu"
            >
              <X className="size-4" />
            </Button>
          </div>

          <nav
            className="flex-1 space-y-1 px-3 py-4"
            aria-label="Navegação principal"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    "relative flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors",
                    isActive
                      ? "bg-[#F0F2F0] font-medium text-[#1E3A34] before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-[#1E3A34]"
                      : "text-[#52525B] hover:bg-[#FAFAF8] hover:text-[#18181B]"
                  )}
                >
                  <Icon
                    className={cn(
                      "size-4 shrink-0",
                      isActive ? "text-[#1E3A34]" : "text-[#71717A]"
                    )}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-[#E5E5E0] p-3">
            <button
              type="button"
              onClick={logout}
              className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-[#52525B] transition-colors hover:bg-[#F7F7F5] hover:text-[#18181B]"
            >
              <LogOut className="size-4 shrink-0 text-[#71717A]" />
              <span>Sair</span>
            </button>
          </div>
        </aside>

        {/* Área principal */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 items-center gap-3 border-b border-[#E5E5E0] bg-white px-4 lg:hidden">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="text-[#52525B]"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu"
            >
              <Menu className="size-5" />
            </Button>
            <span className="font-serif text-base font-semibold tracking-tight text-[#18181B]">
              CognIA
            </span>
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
        <div className="flex min-h-screen items-center justify-center bg-[#F7F7F5]">
          <div className="flex items-center gap-2 text-sm text-[#71717A]">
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
