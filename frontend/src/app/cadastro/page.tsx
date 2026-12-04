"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@/lib/api";

export default function CadastroPage() {
  const { cadastrar, login, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  const [nome, setNome] = useState("");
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

    if (!nome.trim() || !email.trim() || !senha) {
      setErro("Preencha todos os campos obrigatórios.");
      return;
    }

    if (senha.length < 6) {
      setErro("A senha deve ter pelo menos 6 caracteres.");
      return;
    }

    setSubmitting(true);
    try {
      await cadastrar(nome, email, senha);
      await login(email, senha);
      router.replace("/pacientes");
    } catch (error) {
      if (error instanceof ApiError) {
        setErro(error.detail);
      } else {
        setErro("Não foi possível concluir o cadastro. Tente novamente.");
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
            Criar conta profissional
          </h1>
          <p className="mt-1 text-sm text-[#52525B]">
            Cadastre seus dados para organizar pacientes, agenda e evoluções
            clínicas.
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
                htmlFor="nome"
                className="text-xs font-medium text-[#52525B]"
              >
                Nome completo
              </label>
              <Input
                id="nome"
                type="text"
                autoComplete="name"
                placeholder="Dra. Maria Silva"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                disabled={submitting}
                className="h-9 rounded-md border-[#E5E5E0] bg-white text-sm text-[#18181B] placeholder:text-[#71717A] focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="text-xs font-medium text-[#52525B]"
              >
                E-mail profissional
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
              <label
                htmlFor="senha"
                className="text-xs font-medium text-[#52525B]"
              >
                Senha
              </label>
              <Input
                id="senha"
                type="password"
                autoComplete="new-password"
                placeholder="Mínimo de 6 caracteres"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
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
                  Criando conta...
                </>
              ) : (
                "Criar conta"
              )}
            </Button>
          </div>

          <div className="border-t border-[#E5E5E0] bg-[#FAFAF8] px-6 py-4 text-center text-xs text-[#52525B]">
            <span>Já possui uma conta?</span>
            <Link
              href="/login"
              className="ml-1.5 font-medium text-[#1E3A34] underline-offset-4 hover:underline"
            >
              Fazer login
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
