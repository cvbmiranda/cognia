"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Download,
  GitBranch,
  Loader2,
  Lock,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { FORMATOS_OPCOES, obterRotuloFormato } from "@/lib/formatos";
import { evolucaoService } from "@/services/evolucao";
import type {
  Evolucao,
  FormatoDocumento,
  StatusDocumento,
} from "@/types/api";

const STATUS_BADGE_CLASSES: Record<StatusDocumento, string> = {
  Processando: "bg-[var(--info-bg)] text-[var(--info)]",
  Rascunho: "bg-[var(--accent-soft)] text-[var(--accent)]",
  Finalizado: "bg-[var(--success-bg)] text-[var(--success)]",
  "Erro IA": "bg-[var(--danger-bg)] text-[var(--danger)]",
};

function formatarDataHora(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function formatarCarimboAssinatura(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const data = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
  const hora = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
  return `${data} às ${hora}`;
}

function formatarTaxaEdicao(valor: number | null | undefined): string | null {
  if (valor === null || valor === undefined) return null;
  return `${valor.toFixed(1).replace(".", ",")}%`;
}

const inputClasses =
  "rounded-[10px] border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] focus-visible:ring-0";

function EvolucaoDetalheContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const evolucaoId = params.id;

  const [evolucao, setEvolucao] = useState<Evolucao | null>(null);
  const [retificacoes, setRetificacoes] = useState<Evolucao[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  // Edição e revisão
  const [textoEdicao, setTextoEdicao] = useState("");
  const [formatoReprocessar, setFormatoReprocessar] =
    useState<FormatoDocumento>("SOAP");
  const [mostrarAnotacoes, setMostrarAnotacoes] = useState(true);

  // Ações
  const [reprocessando, setReprocessando] = useState(false);
  const [confirmarFinalizarAberto, setConfirmarFinalizarAberto] =
    useState(false);
  const [finalizando, setFinalizando] = useState(false);
  const [exportandoPdf, setExportandoPdf] = useState(false);
  const [confirmarExcluirAberto, setConfirmarExcluirAberto] = useState(false);
  const [excluindo, setExcluindo] = useState(false);

  // Modal Retificação
  const [modalRetificarAberto, setModalRetificarAberto] = useState(false);
  const [motivoRetificacao, setMotivoRetificacao] = useState("");
  const [textoRetificacao, setTextoRetificacao] = useState("");
  const [retificando, setRetificando] = useState(false);
  const [erroRetificacao, setErroRetificacao] = useState<string | null>(null);

  // Carregamento inicial
  useEffect(() => {
    let ativo = true;
    evolucaoService
      .obterEvolucao(evolucaoId)
      .then((dados) => {
        if (!ativo) return;
        setEvolucao(dados);
        setFormatoReprocessar(dados.formato_documento);
        setTextoEdicao(dados.rascunho_ia ?? dados.texto_final ?? "");
        setErro(null);
      })
      .catch((error) => {
        if (!ativo) return;
        if (error instanceof ApiError) {
          setErro(error.detail);
        } else {
          setErro("Não foi possível carregar a evolução clínica.");
        }
      })
      .finally(() => {
        if (ativo) setLoading(false);
      });

    return () => {
      ativo = false;
    };
  }, [evolucaoId]);

  // Polling inteligente a cada 3 segundos enquanto estiver "Processando"
  const statusAtual = evolucao?.status_documento;
  useEffect(() => {
    if (statusAtual !== "Processando") {
      return;
    }

    let ativo = true;
    const intervalId = setInterval(() => {
      evolucaoService
        .obterEvolucao(evolucaoId)
        .then((atualizada) => {
          if (!ativo) return;
          setEvolucao(atualizada);
          if (
            atualizada.status_documento === "Rascunho" &&
            atualizada.rascunho_ia
          ) {
            setTextoEdicao(atualizada.rascunho_ia);
          }
        })
        .catch(() => {
          // Mantém o polling ativo caso haja oscilação momentânea
        });
    }, 3000);

    return () => {
      ativo = false;
      clearInterval(intervalId);
    };
  }, [statusAtual, evolucaoId]);

  // Carrega retificações quando o documento estiver Finalizado
  useEffect(() => {
    if (statusAtual !== "Finalizado") {
      return;
    }

    let ativo = true;
    evolucaoService
      .listarRetificacoes(evolucaoId)
      .then((lista) => {
        if (ativo) setRetificacoes(lista);
      })
      .catch(() => {
        // Silencioso; usuário ainda consegue visualizar o documento principal
      });

    return () => {
      ativo = false;
    };
  }, [statusAtual, evolucaoId]);

  async function handleReprocessar() {
    if (!evolucao) return;
    setErro(null);
    setReprocessando(true);
    try {
      const atualizada = await evolucaoService.reprocessarEvolucao(
        evolucao.id,
        formatoReprocessar
      );
      setEvolucao(atualizada);
      setTextoEdicao("");
    } catch (error) {
      if (error instanceof ApiError) {
        setErro(error.detail);
      } else {
        setErro("Não foi possível solicitar o reprocessamento com a IA.");
      }
    } finally {
      setReprocessando(false);
    }
  }

  async function handleConfirmarFinalizar() {
    if (!evolucao) return;
    if (!textoEdicao.trim()) {
      setErro("Preencha o texto final da evolução antes de assinar.");
      setConfirmarFinalizarAberto(false);
      return;
    }

    setErro(null);
    setFinalizando(true);
    try {
      const finalizada = await evolucaoService.finalizarEvolucao(
        evolucao.id,
        textoEdicao.trim()
      );
      setEvolucao(finalizada);
      setConfirmarFinalizarAberto(false);
    } catch (error) {
      if (error instanceof ApiError) {
        setErro(error.detail);
      } else {
        setErro("Não foi possível finalizar a evolução.");
      }
      setConfirmarFinalizarAberto(false);
    } finally {
      setFinalizando(false);
    }
  }

  function abrirModalRetificacao() {
    setMotivoRetificacao("");
    setTextoRetificacao("");
    setErroRetificacao(null);
    setModalRetificarAberto(true);
  }

  async function handleExportarPdf() {
    if (!evolucao) return;
    setErro(null);
    setExportandoPdf(true);
    try {
      await evolucaoService.baixarPdfEvolucao(evolucao.id);
    } catch (error) {
      if (error instanceof ApiError) {
        setErro(error.detail);
      } else {
        setErro("Não foi possível exportar o PDF. Tente novamente.");
      }
    } finally {
      setExportandoPdf(false);
    }
  }

  async function handleConfirmarExcluir() {
    if (!evolucao) return;
    setErro(null);
    setExcluindo(true);
    try {
      await evolucaoService.excluirEvolucao(evolucao.id);
      router.replace(`/pacientes/${evolucao.paciente_id}`);
    } catch (error) {
      if (error instanceof ApiError) {
        setErro(error.detail);
      } else {
        setErro("Não foi possível excluir o rascunho. Tente novamente.");
      }
      setConfirmarExcluirAberto(false);
    } finally {
      setExcluindo(false);
    }
  }

  async function handleEmitirRetificacao(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!evolucao) return;
    setErroRetificacao(null);

    if (!textoRetificacao.trim()) {
      setErroRetificacao("O texto da retificação é obrigatório.");
      return;
    }

    setRetificando(true);
    try {
      const novaRetificacao = await evolucaoService.retificarEvolucao(
        evolucao.id,
        {
          texto_final: textoRetificacao.trim(),
          motivo: motivoRetificacao.trim() || null,
        }
      );
      setRetificacoes((prev) => [...prev, novaRetificacao]);
      setModalRetificarAberto(false);
    } catch (error) {
      if (error instanceof ApiError) {
        setErroRetificacao(error.detail);
      } else {
        setErroRetificacao("Não foi possível emitir a retificação.");
      }
    } finally {
      setRetificando(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[680px] space-y-6 py-4" aria-busy="true">
        <div className="h-4 w-40 animate-pulse rounded bg-[var(--surface-2)]" />
        <div className="space-y-2">
          <div className="h-7 w-56 animate-pulse rounded bg-[var(--surface-2)]" />
          <div className="h-4 w-72 animate-pulse rounded bg-[var(--surface-2)]" />
        </div>
        <div className="space-y-3 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-8">
          <div className="h-4 w-full animate-pulse rounded bg-[var(--surface-2)]" />
          <div className="h-4 w-11/12 animate-pulse rounded bg-[var(--surface-2)]" />
          <div className="h-4 w-4/5 animate-pulse rounded bg-[var(--surface-2)]" />
        </div>
      </div>
    );
  }

  if (!evolucao) {
    return (
      <div className="mx-auto max-w-[680px] space-y-4">
        <Link
          href="/pacientes"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-3)] transition-colors hover:text-[var(--text-1)]"
        >
          <ArrowLeft className="size-3.5" />
          Voltar para pacientes
        </Link>

        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-[14px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-5 py-4 text-sm text-[var(--danger)]"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{erro ?? "Evolução clínica não encontrada."}</span>
        </div>
      </div>
    );
  }

  const taxaEdicaoFormatada = formatarTaxaEdicao(evolucao.taxa_edicao_ia);

  return (
    <div>
      {/* Barra contextual sticky no topo */}
      <div className="sticky top-0 z-10 -mx-6 -mt-7 mb-6 min-h-[56px] border-b border-[var(--border)] bg-[var(--surface)] px-6 py-2.5 lg:-mx-10 lg:-mt-8 lg:px-10">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={`/pacientes/${evolucao.paciente_id}`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-2)] transition-colors hover:text-[var(--text-1)]"
            >
              <ArrowLeft className="size-3.5" />
              Prontuário
            </Link>

            <span
              className="h-4 w-px bg-[var(--border)]"
              aria-hidden="true"
            />

            <span className="font-display text-sm font-semibold text-[var(--text-1)]">
              {evolucao.evolucao_retificada_id
                ? "Retificação"
                : "Evolução clínica"}
            </span>

            <span className="inline-flex items-center rounded-[7px] bg-[var(--surface-2)] px-2 py-0.5 text-xs font-medium text-[var(--text-2)]">
              {obterRotuloFormato(evolucao.formato_documento)}
            </span>

            <span
              className={`inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[evolucao.status_documento]}`}
            >
              {evolucao.status_documento === "Processando" && (
                <Loader2 className="size-3 animate-spin" />
              )}
              {evolucao.status_documento}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {evolucao.status_documento === "Finalizado" && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={abrirModalRetificacao}
                  className="h-8 rounded-[10px] px-3 text-xs"
                >
                  <GitBranch className="size-3.5" strokeWidth={1.75} />
                  Emitir retificação
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleExportarPdf()}
                  disabled={exportandoPdf}
                  className="h-8 rounded-[10px] px-3 text-xs"
                >
                  {exportandoPdf ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Download className="size-3.5" strokeWidth={1.75} />
                  )}
                  {exportandoPdf ? "Exportando..." : "Exportar PDF"}
                </Button>
              </>
            )}

            {(evolucao.status_documento === "Rascunho" ||
              evolucao.status_documento === "Erro IA") && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirmarExcluirAberto(true)}
                className="h-8 rounded-[10px] px-3 text-xs hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
              >
                <Trash2 className="size-3.5" strokeWidth={1.75} />
                Excluir rascunho
              </Button>
            )}

            {evolucao.status_documento === "Rascunho" && (
              <Button
                type="button"
                size="sm"
                onClick={() => setConfirmarFinalizarAberto(true)}
                disabled={!textoEdicao.trim()}
                className="h-8 rounded-[10px] px-3.5 text-xs"
              >
                Finalizar evolução
              </Button>
            )}

            {evolucao.status_documento === "Erro IA" && textoEdicao.trim() && (
              <Button
                type="button"
                size="sm"
                onClick={() => setConfirmarFinalizarAberto(true)}
                className="h-8 rounded-[10px] px-3.5 text-xs"
              >
                Finalizar evolução
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Coluna centralizada de leitura clínica (max 680px) */}
      <div className="mx-auto max-w-[680px] space-y-6">
        {/* Cabeçalho documental */}
        <header className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-display text-[26px] leading-tight font-semibold tracking-[-0.02em] text-[var(--text-1)]">
              {evolucao.evolucao_retificada_id
                ? "Retificação de evolução clínica"
                : "Evolução clínica"}
            </h1>

            {evolucao.evolucao_retificada_id && (
              <Link
                href={`/evolucoes/${evolucao.evolucao_retificada_id}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary)] underline-offset-4 hover:underline"
              >
                <GitBranch className="size-3.5" />
                Ver evolução original
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-3)]">
            <span className="tabular-nums">
              Criada em {formatarDataHora(evolucao.created_at)}
            </span>
            {evolucao.modelo_ia && (
              <>
                <span aria-hidden="true">·</span>
                <span>Modelo: {evolucao.modelo_ia}</span>
              </>
            )}
            {taxaEdicaoFormatada && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Edição IA: {taxaEdicaoFormatada}
                </span>
              </>
            )}
          </div>
        </header>

        {erro && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[14px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-4 py-3 text-sm text-[var(--danger)]"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{erro}</span>
          </div>
        )}

        {/* ESTADO: PROCESSANDO */}
        {evolucao.status_documento === "Processando" && (
          <section
            className="space-y-5 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8"
            aria-busy="true"
          >
            <div className="flex items-center gap-2.5 text-sm font-medium text-[var(--info)]">
              <Loader2 className="size-4 shrink-0 animate-spin" />
              <span>IA local gerando rascunho…</span>
            </div>

            <div className="space-y-3">
              <div className="h-4 w-3/4 animate-pulse rounded bg-[var(--surface-2)]" />
              <div className="h-4 w-full animate-pulse rounded bg-[var(--surface-2)]" />
              <div className="h-4 w-11/12 animate-pulse rounded bg-[var(--surface-2)]" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-[var(--surface-2)]" />
            </div>

            <p className="text-xs leading-relaxed text-[var(--text-3)]">
              Suas anotações brutas estão salvas com segurança. Esta página é
              atualizada automaticamente assim que o rascunho ficar pronto para
              revisão.
            </p>
          </section>
        )}

        {/* ESTADO: ERRO IA */}
        {evolucao.status_documento === "Erro IA" && (
          <div className="space-y-5">
            <div
              role="alert"
              className="rounded-[14px] border border-[var(--danger)]/20 bg-[var(--danger-bg)] px-5 py-4 text-[var(--danger)]"
            >
              <p className="text-sm font-semibold">
                Não foi possível gerar o rascunho automaticamente
              </p>
              <p className="mt-1 text-xs leading-relaxed opacity-90">
                Suas anotações originais permanecem preservadas. Tente
                reprocessar com a IA ou redija a evolução manualmente abaixo.
              </p>
            </div>

            <section className="space-y-5 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-6">
              <div className="flex flex-wrap items-center gap-2.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)]/60 px-3.5 py-2.5">
                <label
                  htmlFor="formato-retry"
                  className="text-xs font-medium text-[var(--text-2)]"
                >
                  Formato
                </label>
                <select
                  id="formato-retry"
                  className="h-8 rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text-1)] outline-none focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)]"
                  value={formatoReprocessar}
                  onChange={(e) =>
                    setFormatoReprocessar(e.target.value as FormatoDocumento)
                  }
                  disabled={reprocessando}
                >
                  {FORMATOS_OPCOES.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleReprocessar()}
                  disabled={reprocessando}
                  className="h-8 rounded-[10px] px-3 text-xs"
                >
                  {reprocessando ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="size-3.5" strokeWidth={1.75} />
                  )}
                  Tentar novamente
                </Button>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="texto-manual-erro"
                  className="text-[13px] font-medium text-[var(--text-2)]"
                >
                  Redação manual da evolução
                </label>
                <Textarea
                  id="texto-manual-erro"
                  rows={12}
                  placeholder="Redija o texto final da evolução clínica para finalizar sem o rascunho automático..."
                  value={textoEdicao}
                  onChange={(e) => setTextoEdicao(e.target.value)}
                  className="rounded-[10px] border-[var(--border-strong)] bg-[var(--surface)] px-4 py-3 text-[16px] leading-[1.8] text-[var(--text-1)] placeholder:text-[var(--text-3)] focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] focus-visible:ring-0"
                />
                <div className="flex justify-end pt-2">
                  <Button
                    type="button"
                    onClick={() => setConfirmarFinalizarAberto(true)}
                    disabled={!textoEdicao.trim()}
                    className="h-9 rounded-[10px] px-4"
                  >
                    Finalizar evolução
                  </Button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ESTADO: RASCUNHO (Revisão obrigatória da IA) */}
        {evolucao.status_documento === "Rascunho" && (
          <section className="overflow-hidden rounded-[14px] border border-[var(--border)] border-l-[3px] border-l-[var(--accent)] bg-[var(--surface)]">
            <div className="flex flex-col gap-3 border-b border-[var(--border)] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <span className="inline-flex w-fit items-center rounded-[7px] bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent)]">
                Rascunho gerado por IA — revisão clínica obrigatória
              </span>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Formato para reprocessamento"
                  className="h-8 rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text-1)] outline-none focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)]"
                  value={formatoReprocessar}
                  onChange={(e) =>
                    setFormatoReprocessar(e.target.value as FormatoDocumento)
                  }
                  disabled={reprocessando}
                >
                  {FORMATOS_OPCOES.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleReprocessar()}
                  disabled={reprocessando}
                  className="h-8 rounded-[10px] px-3 text-xs"
                >
                  {reprocessando ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="size-3.5" strokeWidth={1.75} />
                  )}
                  Reprocessar com IA
                </Button>
              </div>
            </div>

            <div className="space-y-4 p-6">
              <Textarea
                aria-label="Texto da evolução clínica"
                rows={14}
                className="rounded-[10px] border-[var(--border-strong)] bg-[var(--surface)] px-4 py-3.5 text-[16px] leading-[1.8] text-[var(--text-1)] focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] focus-visible:ring-0"
                value={textoEdicao}
                onChange={(e) => setTextoEdicao(e.target.value)}
              />

              <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
                <p className="text-xs text-[var(--text-3)]">
                  Revise o texto com atenção antes de assinar o documento.
                </p>
                <Button
                  type="button"
                  onClick={() => setConfirmarFinalizarAberto(true)}
                  disabled={!textoEdicao.trim()}
                  className="h-9 rounded-[10px] px-4"
                >
                  Finalizar evolução
                </Button>
              </div>
            </div>
          </section>
        )}

        {/* ANOTAÇÕES BRUTAS (referência recolhível em Processando, Rascunho e Erro IA) */}
        {evolucao.status_documento !== "Finalizado" && (
          <section className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
            <button
              type="button"
              onClick={() => setMostrarAnotacoes((v) => !v)}
              className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-[var(--surface-2)]"
            >
              <div>
                <h2 className="text-[13px] font-medium text-[var(--text-2)]">
                  Anotações brutas da sessão (referência)
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-3)]">
                  Texto original registrado antes da estruturação do documento.
                </p>
              </div>
              {mostrarAnotacoes ? (
                <ChevronUp className="size-4 shrink-0 text-[var(--text-3)]" />
              ) : (
                <ChevronDown className="size-4 shrink-0 text-[var(--text-3)]" />
              )}
            </button>

          {mostrarAnotacoes && (
            <div className="space-y-4 border-t border-[var(--border)] bg-[var(--surface-2)]/50 px-5 py-4">
              {(evolucao.objetivos_sessao ||
                evolucao.recursos_utilizados ||
                evolucao.rotina_sessao) && (
                <div className="space-y-2.5 border-b border-[var(--border)] pb-3.5 text-xs">
                  {evolucao.objetivos_sessao && (
                    <div>
                      <span className="font-medium text-[var(--text-3)]">
                        Objetivos da sessão:{" "}
                      </span>
                      <span className="text-[var(--text-1)]">
                        {evolucao.objetivos_sessao}
                      </span>
                    </div>
                  )}

                  {evolucao.recursos_utilizados && (
                    <div>
                      <span className="font-medium text-[var(--text-3)]">
                        Recursos utilizados:{" "}
                      </span>
                      <span className="text-[var(--text-1)]">
                        {evolucao.recursos_utilizados}
                      </span>
                    </div>
                  )}

                  {evolucao.rotina_sessao && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <span className="font-medium text-[var(--text-3)]">
                        Rotina:
                      </span>
                      {(
                        [
                          ["Água", evolucao.rotina_sessao.agua],
                          ["Lanche", evolucao.rotina_sessao.lanche],
                          ["Banheiro", evolucao.rotina_sessao.banheiro],
                        ] as const
                      ).map(([rotulo, valor]) => {
                        const badgeClass =
                          valor === "Sim"
                            ? "bg-[var(--success-bg)] text-[var(--success)]"
                            : valor === "Não"
                              ? "bg-[var(--neutral-bg)] text-[var(--neutral-badge)]"
                              : "bg-[var(--surface)] text-[var(--text-3)] border border-[var(--border)]";

                        return (
                          <span
                            key={rotulo}
                            className={`inline-flex items-center rounded-[7px] px-2 py-0.5 text-[11px] font-medium ${badgeClass}`}
                          >
                            {rotulo}: {valor}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-2)]">
                {evolucao.anotacoes_brutas || "Sem anotações brutas."}
              </p>
            </div>
          )}
          </section>
        )}

        {/* ESTADO: FINALIZADO (Folha de Documento) */}
        {evolucao.status_documento === "Finalizado" && (
          <>
            <article className="space-y-6 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8">
              {/* Carimbo tipográfico discreto de assinatura */}
              <div className="flex items-start gap-3 rounded-[10px] border border-[var(--success)]/30 bg-[var(--success-bg)] px-4 py-3 text-[var(--success)]">
                <Lock className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold tracking-[0.06em] tabular-nums uppercase">
                    ASSINADO EM{" "}
                    {formatarCarimboAssinatura(evolucao.finalizado_em)}
                  </p>
                  <p className="text-xs opacity-90">
                    Documento clínico imutável. Correções ou complementos
                    posteriores devem ser emitidos como retificação vinculada.
                  </p>
                </div>
              </div>

              {evolucao.evolucao_retificada_id && evolucao.anotacoes_brutas && (
                <div className="rounded-[10px] bg-[var(--surface-2)]/60 px-4 py-2.5 text-xs text-[var(--text-2)]">
                  <span className="font-semibold text-[var(--text-1)]">
                    Motivo da retificação:
                  </span>{" "}
                  {evolucao.anotacoes_brutas}
                </div>
              )}

              {/* Texto clínico em leitura confortável (16px / 1.8) */}
              <div className="whitespace-pre-wrap font-sans text-[16px] leading-[1.8] text-[var(--text-1)]">
                {evolucao.texto_final || "Sem conteúdo final registrado."}
              </div>
            </article>

            {/* Retificações vinculadas */}
            <section className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-6 py-4">
                <div>
                  <h2 className="font-display text-sm font-semibold text-[var(--text-1)]">
                    Retificações vinculadas
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-3)]">
                    Adendos e correções emitidos em ordem cronológica sem
                    alterar o documento original.
                  </p>
                </div>
                <span className="text-xs tabular-nums text-[var(--text-3)]">
                  {retificacoes.length}{" "}
                  {retificacoes.length === 1 ? "registro" : "registros"}
                </span>
              </div>

              {retificacoes.length === 0 ? (
                <div className="px-6 py-8 text-sm text-[var(--text-3)]">
                  Nenhuma retificação emitida para esta evolução.
                </div>
              ) : (
                <ol className="divide-y divide-[var(--border)]">
                  {retificacoes.map((retif, index) => (
                    <li key={retif.id} className="space-y-2.5 px-6 py-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-display text-xs font-semibold text-[var(--text-1)]">
                          Retificação #{index + 1}
                        </span>
                        <span className="text-xs tabular-nums text-[var(--text-3)]">
                          Emitida em{" "}
                          {formatarDataHora(
                            retif.finalizado_em ?? retif.created_at
                          )}
                        </span>
                      </div>

                      {retif.anotacoes_brutas && (
                        <p className="text-xs text-[var(--text-2)]">
                          <span className="font-medium text-[var(--text-3)]">
                            Motivo:
                          </span>{" "}
                          {retif.anotacoes_brutas}
                        </p>
                      )}

                      <p className="whitespace-pre-wrap text-[15px] leading-[1.75] text-[var(--text-1)]">
                        {retif.texto_final}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </>
        )}
      </div>

      {/* Modal de confirmação de exclusão de rascunho */}
      {confirmarExcluirAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-confirmar-exclusao-rascunho"
        >
          <div className="w-full max-w-md overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <h2
                id="titulo-confirmar-exclusao-rascunho"
                className="font-display text-lg font-semibold text-[var(--text-1)]"
              >
                Excluir rascunho?
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-2)]">
                Este rascunho ainda não foi assinado e será removido
                permanentemente do prontuário. Esta ação não pode ser desfeita.
              </p>
            </div>
            <div className="flex justify-end gap-2 px-5 py-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setConfirmarExcluirAberto(false)}
                disabled={excluindo}
                className="rounded-[10px]"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => void handleConfirmarExcluir()}
                disabled={excluindo}
                className="rounded-[10px]"
              >
                {excluindo ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Excluindo...
                  </>
                ) : (
                  "Excluir rascunho"
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de confirmação de finalização */}
      {confirmarFinalizarAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-confirmar-finalizacao"
        >
          <div className="w-full max-w-md overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <h2
                id="titulo-confirmar-finalizacao"
                className="font-display text-lg font-semibold text-[var(--text-1)]"
              >
                Finalizar evolução clínica?
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-2)]">
                Ao confirmar, este documento será assinado e se tornará
                permanente e imutável no prontuário. Correções futuras deverão
                ser feitas por meio de retificação.
              </p>
            </div>
            <div className="flex justify-end gap-2 px-5 py-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setConfirmarFinalizarAberto(false)}
                disabled={finalizando}
                className="rounded-[10px]"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={() => void handleConfirmarFinalizar()}
                disabled={finalizando}
                className="rounded-[10px]"
              >
                {finalizando ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Finalizando...
                  </>
                ) : (
                  "Confirmar e finalizar"
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Emitir Retificação */}
      {modalRetificarAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-emitir-retificacao"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
              <div>
                <h2
                  id="titulo-emitir-retificacao"
                  className="font-display text-lg font-semibold text-[var(--text-1)]"
                >
                  Emitir retificação
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-3)]">
                  Um novo registro imutável será criado e vinculado a esta
                  evolução original.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalRetificarAberto(false)}
                className="rounded-md p-1 text-[var(--text-3)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-1)]"
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleEmitirRetificacao} className="space-y-4 p-5">
              {erroRetificacao && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{erroRetificacao}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="motivo-retificacao"
                  className="text-xs font-medium text-[var(--text-2)]"
                >
                  Motivo da retificação (opcional)
                </label>
                <Input
                  id="motivo-retificacao"
                  placeholder="Ex.: Correção de data ou complemento de conduta"
                  value={motivoRetificacao}
                  onChange={(e) => setMotivoRetificacao(e.target.value)}
                  disabled={retificando}
                  className={`h-9 ${inputClasses}`}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="texto-retificacao"
                  className="text-xs font-medium text-[var(--text-2)]"
                >
                  Texto da retificação *
                </label>
                <Textarea
                  id="texto-retificacao"
                  rows={6}
                  placeholder="Descreva a retificação ou adendo clínico..."
                  value={textoRetificacao}
                  onChange={(e) => setTextoRetificacao(e.target.value)}
                  disabled={retificando}
                  className={`${inputClasses} leading-relaxed`}
                  required
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setModalRetificarAberto(false)}
                  disabled={retificando}
                  className="rounded-[10px]"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={retificando}
                  className="rounded-[10px]"
                >
                  {retificando ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Registrando...
                    </>
                  ) : (
                    "Registrar retificação"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function EvolucaoDetalhePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex max-w-[680px] items-center justify-center py-20 text-sm text-[var(--text-3)]">
          <Loader2 className="mr-2 size-4 animate-spin" />
          Carregando evolução clínica...
        </div>
      }
    >
      <EvolucaoDetalheContent />
    </Suspense>
  );
}
