"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, FileText, Loader2, Lock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@/lib/api";
import { authService } from "@/services/auth";

const inputClasses =
  "h-9 rounded-[10px] border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] focus-visible:ring-0";

function formatarLinhaCrpPreview(crp: string): string {
  const limpo = crp.trim();
  if (!limpo) {
    return "Registro profissional (CRP): ________________________";
  }
  return limpo.toUpperCase().startsWith("CRP") ? limpo : `CRP: ${limpo}`;
}

export default function PerfilPageClient() {
  const { user, setUser } = useAuth();

  // Bloco 1: Dados profissionais
  const [nome, setNome] = useState(user?.nome ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [crp, setCrp] = useState(user?.crp ?? "");
  const [areaAtuacao, setAreaAtuacao] = useState(user?.area_atuacao ?? "");
  const [carregandoPerfil, setCarregandoPerfil] = useState(!user);
  const [salvandoPerfil, setSalvandoPerfil] = useState(false);
  const [erroPerfil, setErroPerfil] = useState<string | null>(null);
  const [sucessoPerfil, setSucessoPerfil] = useState<string | null>(null);

  // Bloco 3: Alterar senha
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [salvandoSenha, setSalvandoSenha] = useState(false);
  const [erroSenha, setErroSenha] = useState<string | null>(null);
  const [sucessoSenha, setSucessoSenha] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    authService
      .obterPerfil()
      .then((dados) => {
        if (!ativo) return;
        setUser(dados);
        setNome(dados.nome);
        setEmail(dados.email);
        setCrp(dados.crp ?? "");
        setAreaAtuacao(dados.area_atuacao ?? "");
      })
      .catch((error) => {
        if (!ativo) return;
        if (error instanceof ApiError) {
          setErroPerfil(error.detail);
        } else {
          setErroPerfil("Não foi possível carregar os dados do perfil.");
        }
      })
      .finally(() => {
        if (ativo) setCarregandoPerfil(false);
      });

    return () => {
      ativo = false;
    };
  }, [setUser]);

  async function handleSalvarPerfil(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErroPerfil(null);
    setSucessoPerfil(null);

    if (!nome.trim()) {
      setErroPerfil("O nome completo é obrigatório.");
      return;
    }

    setSalvandoPerfil(true);
    try {
      const atualizado = await authService.atualizarPerfil({
        nome: nome.trim(),
        crp: crp.trim() || null,
        area_atuacao: areaAtuacao.trim() || null,
      });
      setUser(atualizado);
      setNome(atualizado.nome);
      setCrp(atualizado.crp ?? "");
      setAreaAtuacao(atualizado.area_atuacao ?? "");
      setSucessoPerfil("Dados profissionais atualizados com sucesso.");
    } catch (error) {
      if (error instanceof ApiError) {
        setErroPerfil(error.detail);
      } else {
        setErroPerfil("Não foi possível salvar as alterações.");
      }
    } finally {
      setSalvandoPerfil(false);
    }
  }

  async function handleAlterarSenha(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErroSenha(null);
    setSucessoSenha(null);

    if (!senhaAtual || !novaSenha || !confirmarSenha) {
      setErroSenha("Preencha todos os campos de senha.");
      return;
    }

    if (novaSenha.length < 6) {
      setErroSenha("A nova senha deve ter pelo menos 6 caracteres.");
      return;
    }

    if (novaSenha !== confirmarSenha) {
      setErroSenha("A confirmação da nova senha não coincide.");
      return;
    }

    setSalvandoSenha(true);
    try {
      const resp = await authService.alterarSenha(senhaAtual, novaSenha);
      setSucessoSenha(resp.message);
      setSenhaAtual("");
      setNovaSenha("");
      setConfirmarSenha("");
    } catch (error) {
      if (error instanceof ApiError) {
        setErroSenha(error.detail);
      } else {
        setErroSenha("Não foi possível atualizar a senha.");
      }
    } finally {
      setSalvandoSenha(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <header>
        <h1 className="font-display text-[30px] leading-tight font-semibold tracking-[-0.02em] text-[var(--text-1)]">
          Perfil
        </h1>
        <p className="mt-1 text-sm text-[var(--text-2)]">
          Identificação profissional utilizada nos documentos clínicos e
          configurações de segurança da conta.
        </p>
      </header>

      {carregandoPerfil ? (
        <div className="grid gap-6 lg:grid-cols-12" aria-busy="true">
          <div className="h-80 animate-pulse rounded-[14px] border border-[var(--border)] bg-[var(--surface)] lg:col-span-7" />
          <div className="h-56 animate-pulse rounded-[14px] border border-[var(--border)] bg-[var(--surface)] lg:col-span-5" />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Coluna principal: Dados profissionais + Segurança */}
          <div className="space-y-6 lg:col-span-7">
            {/* Bloco 1: Dados profissionais */}
            <section className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
              <div className="border-b border-[var(--border)] px-6 py-4">
                <h2 className="font-display text-base font-semibold text-[var(--text-1)]">
                  Dados profissionais
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-3)]">
                  Informações exibidas na barra lateral e nos registros em PDF.
                </p>
              </div>

              <form onSubmit={handleSalvarPerfil} className="space-y-4 p-6">
                {erroPerfil && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <span>{erroPerfil}</span>
                  </div>
                )}

                {sucessoPerfil && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-[10px] border border-[var(--success)]/30 bg-[var(--success-bg)] px-3.5 py-2.5 text-sm text-[var(--success)]"
                  >
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                    <span>{sucessoPerfil}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="perfil-email"
                    className="text-xs font-medium text-[var(--text-2)]"
                  >
                    E-mail
                  </label>
                  <Input
                    id="perfil-email"
                    type="email"
                    value={email}
                    readOnly
                    disabled
                    className="h-9 rounded-[10px] border-[var(--border)] bg-[var(--surface-2)] text-sm text-[var(--text-2)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="perfil-nome"
                    className="text-xs font-medium text-[var(--text-2)]"
                  >
                    Nome completo *
                  </label>
                  <Input
                    id="perfil-nome"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    disabled={salvandoPerfil}
                    className={inputClasses}
                    required
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="perfil-crp"
                      className="text-xs font-medium text-[var(--text-2)]"
                    >
                      Registro profissional (CRP)
                    </label>
                    <Input
                      id="perfil-crp"
                      placeholder="Ex.: CRP 01/12345"
                      maxLength={40}
                      value={crp}
                      onChange={(e) => setCrp(e.target.value)}
                      disabled={salvandoPerfil}
                      className={inputClasses}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="perfil-area"
                      className="text-xs font-medium text-[var(--text-2)]"
                    >
                      Área de atuação
                    </label>
                    <Input
                      id="perfil-area"
                      placeholder="Ex.: Psicologia Clínica, Psicologia (ABA)"
                      maxLength={120}
                      value={areaAtuacao}
                      onChange={(e) => setAreaAtuacao(e.target.value)}
                      disabled={salvandoPerfil}
                      className={inputClasses}
                    />
                  </div>
                </div>

                <div className="flex justify-end border-t border-[var(--border)] pt-4">
                  <Button
                    type="submit"
                    disabled={salvandoPerfil}
                    className="h-9 rounded-[10px] px-4"
                  >
                    {salvandoPerfil ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Salvando...
                      </>
                    ) : (
                      "Salvar alterações"
                    )}
                  </Button>
                </div>
              </form>
            </section>

            {/* Bloco 3: Segurança (Alterar senha) */}
            <section className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
              <div className="flex items-start gap-3 border-b border-[var(--border)] px-6 py-4">
                <Lock
                  className="mt-0.5 size-4 shrink-0 text-[var(--text-3)]"
                  strokeWidth={1.75}
                />
                <div>
                  <h2 className="font-display text-base font-semibold text-[var(--text-1)]">
                    Segurança
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-3)]">
                    Atualize sua senha de acesso à plataforma.
                  </p>
                </div>
              </div>

              <form onSubmit={handleAlterarSenha} className="space-y-4 p-6">
                {erroSenha && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <span>{erroSenha}</span>
                  </div>
                )}

                {sucessoSenha && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-[10px] border border-[var(--success)]/30 bg-[var(--success-bg)] px-3.5 py-2.5 text-sm text-[var(--success)]"
                  >
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                    <span>{sucessoSenha}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="senha-atual"
                    className="text-xs font-medium text-[var(--text-2)]"
                  >
                    Senha atual *
                  </label>
                  <Input
                    id="senha-atual"
                    type="password"
                    autoComplete="current-password"
                    value={senhaAtual}
                    onChange={(e) => setSenhaAtual(e.target.value)}
                    disabled={salvandoSenha}
                    className={inputClasses}
                    required
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="nova-senha"
                      className="text-xs font-medium text-[var(--text-2)]"
                    >
                      Nova senha *
                    </label>
                    <Input
                      id="nova-senha"
                      type="password"
                      autoComplete="new-password"
                      placeholder="Mínimo de 6 caracteres"
                      minLength={6}
                      value={novaSenha}
                      onChange={(e) => setNovaSenha(e.target.value)}
                      disabled={salvandoSenha}
                      className={inputClasses}
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="confirmar-nova-senha"
                      className="text-xs font-medium text-[var(--text-2)]"
                    >
                      Confirmar nova senha *
                    </label>
                    <Input
                      id="confirmar-nova-senha"
                      type="password"
                      autoComplete="new-password"
                      placeholder="Repita a nova senha"
                      minLength={6}
                      value={confirmarSenha}
                      onChange={(e) => setConfirmarSenha(e.target.value)}
                      disabled={salvandoSenha}
                      className={inputClasses}
                      required
                    />
                  </div>
                </div>

                <div className="flex justify-end border-t border-[var(--border)] pt-4">
                  <Button
                    type="submit"
                    variant="secondary"
                    disabled={salvandoSenha}
                    className="h-9 rounded-[10px] px-4"
                  >
                    {salvandoSenha ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Atualizando...
                      </>
                    ) : (
                      "Atualizar senha"
                    )}
                  </Button>
                </div>
              </form>
            </section>
          </div>

          {/* Coluna lateral: Bloco 2 — Prévia de assinatura nos PDFs */}
          <aside className="lg:col-span-5">
            <section className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)] lg:sticky lg:top-8">
              <div className="flex items-start gap-2.5 border-b border-[var(--border)] px-5 py-4">
                <FileText
                  className="mt-0.5 size-4 shrink-0 text-[var(--primary)]"
                  strokeWidth={1.75}
                />
                <div>
                  <h2 className="font-display text-sm font-semibold text-[var(--text-1)]">
                    Prévia de assinatura nos PDFs
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-3)]">
                    Visualização em tempo real do bloco formal de assinatura e
                    carimbo (padrão CFP).
                  </p>
                </div>
              </div>

              <div className="p-6">
                <div className="rounded-[10px] border border-[var(--border)] bg-[var(--bg)] px-6 py-8 text-center">
                  <p className="text-[11px] tabular-nums text-[var(--text-3)]">
                    Emitido em 04/12/2026 09:30
                  </p>

                  <div className="mx-auto mt-8 mb-3 w-52 border-t border-[var(--border-strong)]" />

                  <p className="font-display text-sm font-semibold text-[var(--text-1)]">
                    {nome.trim() || "Nome do profissional"}
                  </p>

                  {areaAtuacao.trim() && (
                    <p className="mt-0.5 text-xs text-[var(--text-2)]">
                      {areaAtuacao.trim()}
                    </p>
                  )}

                  <p className="mt-0.5 text-xs text-[var(--text-2)]">
                    {formatarLinhaCrpPreview(crp)}
                  </p>
                </div>
              </div>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
