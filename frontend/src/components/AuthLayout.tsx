import type { ReactNode } from "react";
import { Cpu, FileText, ShieldCheck } from "lucide-react";

import { CogniaLogo } from "@/components/CogniaLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

interface AuthLayoutProps {
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}

const HIGHLIGHTS = [
  {
    icon: Cpu,
    text: "Rascunhos de evolução gerados por IA local, sempre com revisão clínica obrigatória",
  },
  {
    icon: FileText,
    text: "Formatos clínicos SOAP, DAP, Livre, Ficha Clínica e Infantil / ABA adaptados à sua prática",
  },
  {
    icon: ShieldCheck,
    text: "Documentos assinados, imutáveis, retificáveis e prontos para exportação em PDF no padrão CFP",
  },
];

export function AuthLayout({
  title,
  description,
  children,
  footer,
}: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text-1)] lg:flex-row">
      {/* Painel esquerdo (~42%) */}
      <aside className="flex flex-col justify-between gap-8 border-b border-[var(--border)] bg-[var(--primary-soft)] px-6 py-8 dark:bg-[#152E2B] lg:w-[42%] lg:border-r lg:border-b-0 lg:px-12 lg:py-10">
        <div>
          <CogniaLogo variant="horizontal" size="md" />
        </div>

        <div className="my-auto max-w-md space-y-6 py-2 lg:py-8">
          <div className="space-y-2.5">
            <h2 className="font-display text-2xl font-semibold leading-snug tracking-tight text-[var(--text-1)] lg:text-[28px]">
              O prontuário que pensa junto com você
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-2)]">
              Organize pacientes, agenda e evoluções clínicas em um ambiente
              sob medida para a prática em saúde mental.
            </p>
          </div>

          <ul className="space-y-3.5">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li
                key={text}
                className="flex items-start gap-3 text-sm leading-relaxed text-[var(--text-2)]"
              >
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-[var(--surface)]/80 text-[var(--primary)]">
                  <Icon className="size-4" strokeWidth={1.5} />
                </span>
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border)]/70 pt-5">
          <p className="max-w-xs text-xs leading-relaxed text-[var(--text-3)]">
            Dados clínicos armazenados com criptografia em repouso em
            conformidade com a LGPD.
          </p>
          <ThemeToggle />
        </div>
      </aside>

      {/* Painel direito (~58%) */}
      <main className="flex flex-1 items-center justify-center bg-[var(--bg)] px-4 py-10 sm:px-8 lg:px-12">
        <div className="w-full max-w-[400px] overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
          <div className="px-6 pt-6 pb-2">
            <h1 className="font-display text-xl font-semibold tracking-tight text-[var(--text-1)]">
              {title}
            </h1>
            <p className="mt-1 text-sm leading-relaxed text-[var(--text-2)]">
              {description}
            </p>
          </div>

          <div className="px-6 py-5">{children}</div>

          {footer && (
            <div className="border-t border-[var(--border)] bg-[var(--surface-2)]/50 px-6 py-4 text-center text-xs text-[var(--text-2)]">
              {footer}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
