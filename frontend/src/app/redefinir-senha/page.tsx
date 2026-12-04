"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api";
import { authService } from "@/services/auth";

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
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F7F5] px-4 py-12 text-[#18181B]">
      <div className="mb-8 text-center">
        <p className="font-serif text-2xl font-semibold leading-tight tracking-tight text-[#18181B]">
          CognIA
        </p>
        <p className="mt-0.5 text-[11px] font-medium tracking-wide text-[#71717A]">
          Prontuário Clínico
        </p>
      </div>

      <div className="w-full max-w-md overflow-hidden rounded-lg border border-[#E5E5E0] bg-white">
        <div className="px-6 pt-6 pb-2">
          <h1 className="font-serif text-xl font-semibold tracking-tight text-[#18181B]">
            Definir nova senha
          </h1>
          <p className="mt-1 text-sm text-[#52525B]">
            Escolha uma nova senha para voltar a acessar sua conta.
          </p>
        </div>

        {!token ? (
          <div className="space-y-4 px-6 py-5">
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>
                Link de redefinição inválido ou incompleto. Solicite um novo
                link para continuar.
              </span>
            </div>

            <Link
              href="/esqueci-senha"
              className="inline-flex h-9 w-full items-center justify-center rounded-md bg-[#1E3A34] px-4 text-sm font-medium text-white transition-colors hover:bg-[#162B26]"
            >
              Solicitar novo link
            </Link>
          </div>
        ) : sucesso ? (
          <div className="space-y-4 px-6 py-5">
            <div className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              <span>
                Senha redefinida com sucesso. Você será redirecionado para o
                login em instantes.
              </span>
            </div>

            <Link
              href="/login"
              className="inline-flex h-9 w-full items-center justify-center rounded-md bg-[#1E3A34] px-4 text-sm font-medium text-white transition-colors hover:bg-[#162B26]"
            >
              Ir para o login agora
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="space-y-4 px-6 py-5">
              {erro && (
                <div
                  role="alert"
                  className="space-y-2 rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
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
                  className="text-xs font-medium text-[#52525B]"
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
                  className="h-9 rounded-md border-[#E5E5E0] bg-white text-sm text-[#18181B] placeholder:text-[#71717A] focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="confirmar-senha"
                  className="text-xs font-medium text-[#52525B]"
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
                  className="h-9 rounded-md border-[#E5E5E0] bg-white text-sm text-[#18181B] placeholder:text-[#71717A] focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                  required
                />
              </div>

              <Button
                type="submit"
                className="h-9 w-full rounded-md bg-[#1E3A34] text-sm font-medium text-white hover:bg-[#162B26]"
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
            </div>

            <div className="border-t border-[#E5E5E0] bg-[#FAFAF8] px-6 py-4 text-center text-xs text-[#52525B]">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 font-medium text-[#1E3A34] underline-offset-4 hover:underline"
              >
                <ArrowLeft className="size-3.5" />
                Voltar para o login
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default function RedefinirSenhaPage() {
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
      <RedefinirSenhaContent />
    </Suspense>
  );
}
