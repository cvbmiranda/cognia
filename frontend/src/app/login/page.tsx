"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@/lib/api";

export default function LoginPage() {
  const { login, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace("/pacientes");
    }
  }, [isAuthenticated, isLoading, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);

    if (!email.trim() || !senha) {
      setErro("Informe seu e-mail e sua senha para continuar.");
      return;
    }

    setSubmitting(true);
    try {
      await login(email, senha);
      router.replace("/pacientes");
    } catch (error) {
      if (error instanceof ApiError) {
        setErro(error.detail);
      } else {
        setErro("Não foi possível conectar ao servidor. Tente novamente.");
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
            Acessar conta
          </h1>
          <p className="mt-1 text-sm text-[#52525B]">
            Entre com suas credenciais profissionais para acessar o prontuário.
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-4 px-6 py-5">
            {erro && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{erro}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="text-xs font-medium text-[#52525B]"
              >
                E-mail
              </label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="nome@clinica.com.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                className="h-9 rounded-md border-[#E5E5E0] bg-white text-sm text-[#18181B] placeholder:text-[#71717A] focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                required
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="senha"
                  className="text-xs font-medium text-[#52525B]"
                >
                  Senha
                </label>
                <Link
                  href="/esqueci-senha"
                  className="text-xs text-[#52525B] underline-offset-4 transition-colors hover:text-[#18181B] hover:underline"
                >
                  Esqueci minha senha
                </Link>
              </div>
              <Input
                id="senha"
                type="password"
                autoComplete="current-password"
                placeholder="Digite sua senha"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                disabled={submitting}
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
                  Entrando...
                </>
              ) : (
                "Entrar"
              )}
            </Button>
          </div>

          <div className="border-t border-[#E5E5E0] bg-[#FAFAF8] px-6 py-4 text-center text-xs text-[#52525B]">
            <span>Ainda não tem conta?</span>
            <Link
              href="/cadastro"
              className="ml-1.5 font-medium text-[#1E3A34] underline-offset-4 hover:underline"
            >
              Criar cadastro
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
