"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";

import { AuthLayout } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api";
import { authService } from "@/services/auth";

const inputClasses =
  "h-10 rounded-lg border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] focus-visible:ring-0";

export default function EsqueciSenhaPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [mensagemSucesso, setMensagemSucesso] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);

    if (!email.trim()) {
      setErro("Informe seu e-mail profissional para continuar.");
      return;
    }

    setSubmitting(true);
    try {
      const resp = await authService.solicitarRedefinicaoSenha(email);
      setMensagemSucesso(resp.message);
    } catch (error) {
      if (error instanceof ApiError) {
        setErro(error.detail);
      } else {
        setErro("Não foi possível enviar a solicitação. Tente novamente.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Recuperar senha"
      description="Informe o e-mail da sua conta para receber o link de redefinição de senha."
      footer={
        !mensagemSucesso ? (
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 font-semibold text-[var(--primary)] underline-offset-4 hover:underline"
          >
            <ArrowLeft className="size-3.5" />
            Voltar para o login
          </Link>
        ) : undefined
      }
    >
      {mensagemSucesso ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-[var(--success)]/30 bg-[var(--success-bg)] px-3.5 py-2.5 text-sm text-[var(--success)]">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <span>{mensagemSucesso}</span>
          </div>

          <Link
            href="/login"
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--on-primary)] transition-colors hover:bg-[var(--primary-hover)]"
          >
            <ArrowLeft className="size-4" />
            Voltar para o login
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {erro && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{erro}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="email"
              className="text-xs font-medium text-[var(--text-2)]"
            >
              E-mail cadastrado
            </label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="nome@clinica.com.br"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              className={inputClasses}
              required
            />
          </div>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={submitting}
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Enviando...
              </>
            ) : (
              "Enviar instruções"
            )}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
