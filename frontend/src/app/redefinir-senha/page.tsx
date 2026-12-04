"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";

import { AuthLayout } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api";
import { authService } from "@/services/auth";

const inputClasses =
  "h-10 rounded-lg border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] focus-visible:ring-0";

function RedefinirSenhaContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token")?.trim() ?? "";

  const [novaSenha, setNovaSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [tokenInvalidoApi, setTokenInvalidoApi] = useState(false);
  const [sucesso, setSucesso] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);
    setTokenInvalidoApi(false);

    if (novaSenha.length < 6) {
      setErro("A nova senha deve ter pelo menos 6 caracteres.");
      return;
    }

    if (novaSenha !== confirmarSenha) {
      setErro("As senhas informadas não coincidem.");
      return;
    }

    setSubmitting(true);
    try {
      await authService.redefinirSenha(token, novaSenha);
      setSucesso(true);
      setTimeout(() => {
        router.replace("/login");
      }, 2500);
    } catch (error) {
      if (error instanceof ApiError) {
        setErro(error.detail);
        if (error.status === 400) {
          setTokenInvalidoApi(true);
        }
      } else {
        setErro("Não foi possível redefinir a senha. Tente novamente.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Definir nova senha"
      description="Escolha uma nova senha para voltar a acessar sua conta."
      footer={
        token && !sucesso ? (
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
      {!token ? (
        <div className="space-y-4">
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>
              Link de redefinição inválido ou incompleto. Solicite um novo link
              para continuar.
            </span>
          </div>

          <Link
            href="/esqueci-senha"
            className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--on-primary)] transition-colors hover:bg-[var(--primary-hover)]"
          >
            Solicitar novo link
          </Link>
        </div>
      ) : sucesso ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-lg border border-[var(--success)]/30 bg-[var(--success-bg)] px-3.5 py-2.5 text-sm text-[var(--success)]">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <span>
              Senha redefinida com sucesso. Você será redirecionado para o login
              em instantes.
            </span>
          </div>

          <Link
            href="/login"
            className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--on-primary)] transition-colors hover:bg-[var(--primary-hover)]"
          >
            Ir para o login agora
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {erro && (
            <div
              role="alert"
              className="space-y-2 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{erro}</span>
              </div>
              {tokenInvalidoApi && (
                <Link
                  href="/esqueci-senha"
                  className="inline-block pl-6 text-xs font-medium underline underline-offset-4"
                >
                  Solicitar um novo link de redefinição
                </Link>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="nova-senha"
              className="text-xs font-medium text-[var(--text-2)]"
            >
              Nova senha
            </label>
            <Input
              id="nova-senha"
              type="password"
              autoComplete="new-password"
              placeholder="Mínimo de 6 caracteres"
              value={novaSenha}
              onChange={(e) => setNovaSenha(e.target.value)}
              disabled={submitting}
              minLength={6}
              className={inputClasses}
              required
            />
            <p className="text-[11px] text-[var(--text-3)]">
              Use pelo menos 6 caracteres.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="confirmar-senha"
              className="text-xs font-medium text-[var(--text-2)]"
            >
              Confirmar nova senha
            </label>
            <Input
              id="confirmar-senha"
              type="password"
              autoComplete="new-password"
              placeholder="Repita a nova senha"
              value={confirmarSenha}
              onChange={(e) => setConfirmarSenha(e.target.value)}
              disabled={submitting}
              minLength={6}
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
                Salvando nova senha...
              </>
            ) : (
              "Salvar nova senha"
            )}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

export default function RedefinirSenhaPage() {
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
      <RedefinirSenhaContent />
    </Suspense>
  );
}
