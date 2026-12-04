"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2 } from "lucide-react";

import { AuthLayout } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@/lib/api";

const inputClasses =
  "h-10 rounded-lg border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] focus-visible:ring-0";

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
    <AuthLayout
      title="Criar conta profissional"
      description="Cadastre seus dados para organizar pacientes, agenda e evoluções clínicas."
      footer={
        <>
          <span>Já possui uma conta?</span>
          <Link
            href="/login"
            className="ml-1.5 font-semibold text-[var(--primary)] underline-offset-4 hover:underline"
          >
            Fazer login
          </Link>
        </>
      }
    >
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
            htmlFor="nome"
            className="text-xs font-medium text-[var(--text-2)]"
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
            className={inputClasses}
            required
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="email"
            className="text-xs font-medium text-[var(--text-2)]"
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
            className={inputClasses}
            required
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="senha"
            className="text-xs font-medium text-[var(--text-2)]"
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
            className={inputClasses}
            required
          />
          <p className="text-[11px] text-[var(--text-3)]">
            Use pelo menos 6 caracteres.
          </p>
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
              Criando conta...
            </>
          ) : (
            "Criar conta"
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}
