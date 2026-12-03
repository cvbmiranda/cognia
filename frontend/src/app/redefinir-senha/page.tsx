"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Brain,
  CheckCircle2,
  Loader2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-muted/30 px-4 py-12">
      <div className="mb-8 flex items-center gap-2.5">
        <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
          <Brain className="size-5" />
        </div>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">CognIA</h1>
          <p className="text-xs text-muted-foreground">Gestão Clínica</p>
        </div>
      </div>

      <Card className="w-full max-w-md shadow-sm">
        <CardHeader className="space-y-1">
          <CardTitle className="text-xl">Redefinir senha</CardTitle>
          <CardDescription>
            Escolha uma nova senha para voltar a acessar sua conta.
          </CardDescription>
        </CardHeader>

        {!token ? (
          <CardContent className="space-y-4">
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>
                Link de redefinição inválido ou incompleto. Solicite um novo
                link para continuar.
              </span>
            </div>

            <Link
              href="/esqueci-senha"
              className="inline-flex h-9 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85"
            >
              Solicitar novo link
            </Link>
          </CardContent>
        ) : sucesso ? (
          <CardContent className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3 text-sm text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              <span>
                Senha redefinida com sucesso! Você será redirecionado para o
                login em instantes.
              </span>
            </div>

            <Link
              href="/login"
              className="inline-flex h-9 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85"
            >
              Ir para o login agora
            </Link>
          </CardContent>
        ) : (
          <form onSubmit={handleSubmit}>
            <CardContent className="space-y-4">
              {erro && (
                <div
                  role="alert"
                  className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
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
                <label htmlFor="nova-senha" className="text-sm font-medium">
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
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="confirmar-senha"
                  className="text-sm font-medium"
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
            </CardContent>

            <CardFooter className="justify-center text-sm text-muted-foreground">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 font-medium text-foreground underline-offset-4 hover:underline"
              >
                <ArrowLeft className="size-3.5" />
                Voltar para o login
              </Link>
            </CardFooter>
          </form>
        )}
      </Card>
    </div>
  );
}

export default function RedefinirSenhaPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-muted/30">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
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
