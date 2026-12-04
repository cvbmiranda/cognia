"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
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
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { evolucaoService } from "@/services/evolucao";
import type {
  Evolucao,
  FormatoDocumento,
  StatusDocumento,
} from "@/types/api";

const FORMATOS: FormatoDocumento[] = ["SOAP", "DAP", "LIVRE"];

const STATUS_BADGE_CLASSES: Record<StatusDocumento, string> = {
  Processando: "bg-sky-50 text-sky-800",
  Rascunho: "bg-amber-50 text-amber-800",
  Finalizado: "bg-[#F0F2F0] text-[#1E3A34]",
  "Erro IA": "bg-[#FEF3F2] text-[#B42318]",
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

function EvolucaoDetalheContent() {
  const params = useParams<{ id: string }>();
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
      <div className="mx-auto max-w-5xl space-y-6" aria-busy="true">
        <div className="h-4 w-44 animate-pulse rounded bg-[#ECECE7]" />
        <div className="space-y-2">
          <div className="h-7 w-56 animate-pulse rounded bg-[#ECECE7]" />
          <div className="h-4 w-72 animate-pulse rounded bg-[#F2F2EE]" />
        </div>
        <div className="h-72 animate-pulse rounded-lg border border-[#E5E5E0] bg-white" />
      </div>
    );
  }

  if (!evolucao) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <Link
          href="/pacientes"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#71717A] transition-colors hover:text-[#18181B]"
        >
          <ArrowLeft className="size-3.5" />
          Voltar para pacientes
        </Link>

        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-lg border border-[#B42318]/25 bg-white px-5 py-4 text-sm text-[#B42318]"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{erro ?? "Evolução clínica não encontrada."}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Navegação superior */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/pacientes/${evolucao.paciente_id}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#71717A] transition-colors hover:text-[#18181B]"
        >
          <ArrowLeft className="size-3.5" />
          Voltar ao prontuário
        </Link>

        {evolucao.evolucao_retificada_id && (
          <Link
            href={`/evolucoes/${evolucao.evolucao_retificada_id}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A34] underline-offset-4 hover:underline"
          >
            <GitBranch className="size-3.5" />
            Ver evolução original retificada
          </Link>
        )}
      </div>

      {/* Cabeçalho documental */}
      <header className="space-y-2 border-b border-[#E5E5E0] pb-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#18181B]">
            {evolucao.evolucao_retificada_id
              ? "Retificação de evolução clínica"
              : "Evolução clínica"}
          </h1>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[evolucao.status_documento]}`}
          >
            {evolucao.status_documento === "Processando" && (
              <Loader2 className="size-3 animate-spin" />
            )}
            {evolucao.status_documento}
          </span>

          <span className="inline-flex items-center rounded bg-[#F2F2EE] px-2 py-0.5 text-xs font-medium text-[#52525B]">
            {evolucao.formato_documento}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#71717A]">
          <span className="tabular-nums">
            Criada em {formatarDataHora(evolucao.created_at)}
          </span>
          {evolucao.modelo_ia && (
            <>
              <span aria-hidden="true">·</span>
              <span>Modelo: {evolucao.modelo_ia}</span>
            </>
          )}
          {evolucao.finalizado_em && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                Finalizada em {formatarDataHora(evolucao.finalizado_em)}
              </span>
            </>
          )}
        </div>
      </header>

      {erro && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[#B42318]/25 bg-white px-4 py-3 text-sm text-[#B42318]"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      {/* ESTADO: PROCESSANDO */}
      {evolucao.status_documento === "Processando" && (
        <section className="rounded-lg border border-[#E5E5E0] bg-white px-6 py-8">
          <div className="flex items-start gap-3">
            <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-[#1E3A34]" />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[#18181B]">
                Gerando rascunho clínico...
              </h2>
              <p className="max-w-xl text-sm leading-relaxed text-[#52525B]">
                Suas anotações brutas estão salvas com segurança. Esta página é
                atualizada automaticamente assim que o rascunho estiver
                disponível para revisão.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* ESTADO: ERRO IA */}
      {evolucao.status_documento === "Erro IA" && (
        <section className="overflow-hidden rounded-lg border border-[#E5E5E0] bg-white">
          <div className="border-b border-[#E5E5E0] border-l-2 border-l-[#B42318] bg-[#FEF3F2]/50 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#B42318]">
              Não foi possível gerar o rascunho automaticamente
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#52525B]">
              Suas anotações originais permanecem preservadas. Tente reprocessar
              o rascunho ou redija o texto final manualmente abaixo.
            </p>
          </div>

          <div className="space-y-5 p-5">
            <div className="flex flex-wrap items-center gap-2.5 rounded-md border border-[#E5E5E0] bg-[#FAFAF8] px-3.5 py-2.5">
              <label
                htmlFor="formato-retry"
                className="text-xs font-medium text-[#52525B]"
              >
                Formato para reprocessamento
              </label>
              <select
                id="formato-retry"
                className="h-8 rounded-md border border-[#E5E5E0] bg-white px-2.5 text-xs text-[#18181B] outline-none focus-visible:border-[#1E3A34] focus-visible:ring-2 focus-visible:ring-[#1E3A34]/20"
                value={formatoReprocessar}
                onChange={(e) =>
                  setFormatoReprocessar(e.target.value as FormatoDocumento)
                }
                disabled={reprocessando}
              >
                {FORMATOS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleReprocessar()}
                disabled={reprocessando}
                className="h-8 rounded-md border-[#E5E5E0] bg-white text-xs font-medium text-[#18181B] hover:bg-[#F7F7F5]"
              >
                {reprocessando ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="size-3.5" />
                )}
                Tentar novamente
              </Button>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="texto-manual-erro"
                className="text-xs font-medium tracking-wide text-[#71717A] uppercase"
              >
                Redação manual da evolução
              </label>
              <Textarea
                id="texto-manual-erro"
                rows={10}
                placeholder="Redija o texto final da evolução clínica para finalizar sem o rascunho automático..."
                value={textoEdicao}
                onChange={(e) => setTextoEdicao(e.target.value)}
                className="rounded-md border-[#E5E5E0] bg-white text-sm leading-relaxed text-[#18181B] focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
              />
              <div className="flex justify-end pt-2">
                <Button
                  type="button"
                  onClick={() => setConfirmarFinalizarAberto(true)}
                  disabled={!textoEdicao.trim()}
                  className="h-9 rounded-md bg-[#1E3A34] px-4 text-sm font-medium text-white hover:bg-[#162B26]"
                >
                  Finalizar evolução
                </Button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ESTADO: RASCUNHO */}
      {evolucao.status_documento === "Rascunho" && (
        <section className="overflow-hidden rounded-lg border border-[#E5E5E0] bg-white">
          <div className="flex items-center gap-2 border-b border-[#E5E5E0] bg-[#FAFAF8] px-5 py-2.5 text-xs text-[#52525B]">
            <span
              className="size-1.5 shrink-0 rounded-full bg-amber-600"
              aria-hidden="true"
            />
            <span>
              Rascunho gerado por IA · Revisão obrigatória antes da assinatura
            </span>
          </div>

          <div className="flex flex-col gap-3 border-b border-[#E5E5E0] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#18181B]">
                Revisão do rascunho clínico
              </h2>
              <p className="mt-0.5 text-xs text-[#71717A]">
                Revise e ajuste o texto antes de assinar e tornar o registro
                definitivo.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Formato para reprocessamento"
                className="h-8 rounded-md border border-[#E5E5E0] bg-white px-2.5 text-xs text-[#18181B] outline-none focus-visible:border-[#1E3A34] focus-visible:ring-2 focus-visible:ring-[#1E3A34]/20"
                value={formatoReprocessar}
                onChange={(e) =>
                  setFormatoReprocessar(e.target.value as FormatoDocumento)
                }
                disabled={reprocessando}
              >
                {FORMATOS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleReprocessar()}
                disabled={reprocessando}
                className="h-8 rounded-md border-[#E5E5E0] bg-white text-xs font-medium text-[#18181B] hover:bg-[#FAFAF8]"
              >
                {reprocessando ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="size-3.5" />
                )}
                Reprocessar
              </Button>
            </div>
          </div>

          <div className="space-y-4 p-5">
            <div className="max-w-3xl">
              <Textarea
                aria-label="Texto da evolução clínica"
                rows={14}
                className="rounded-md border-[#E5E5E0] bg-white px-4 py-3 text-[15px] leading-relaxed text-[#18181B] focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                value={textoEdicao}
                onChange={(e) => setTextoEdicao(e.target.value)}
              />
            </div>

            <div className="flex items-center justify-end border-t border-[#E5E5E0] pt-4">
              <Button
                type="button"
                onClick={() => setConfirmarFinalizarAberto(true)}
                disabled={!textoEdicao.trim()}
                className="h-9 rounded-md bg-[#1E3A34] px-4 text-sm font-medium text-white hover:bg-[#162B26]"
              >
                Finalizar evolução
              </Button>
            </div>
          </div>
        </section>
      )}

      {/* ANOTAÇÕES BRUTAS (acessíveis logo abaixo em Processando, Rascunho e Erro IA) */}
      {evolucao.status_documento !== "Finalizado" && (
        <section className="overflow-hidden rounded-lg border border-[#E5E5E0] bg-white">
          <button
            type="button"
            onClick={() => setMostrarAnotacoes((v) => !v)}
            className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-[#FAFAF8]"
          >
            <div>
              <h2 className="text-xs font-medium tracking-wide text-[#71717A] uppercase">
                Anotações brutas da sessão
              </h2>
              <p className="mt-0.5 text-xs text-[#71717A]">
                Texto original registrado antes da estruturação do documento.
              </p>
            </div>
            {mostrarAnotacoes ? (
              <ChevronUp className="size-4 shrink-0 text-[#71717A]" />
            ) : (
              <ChevronDown className="size-4 shrink-0 text-[#71717A]" />
            )}
          </button>

          {mostrarAnotacoes && (
            <div className="border-t border-[#E5E5E0] bg-[#FAFAF8] px-5 py-4">
              <p className="max-w-prose whitespace-pre-wrap text-sm leading-relaxed text-[#52525B]">
                {evolucao.anotacoes_brutas || "Sem anotações brutas."}
              </p>
            </div>
          )}
        </section>
      )}

      {/* ESTADO: FINALIZADO */}
      {evolucao.status_documento === "Finalizado" && (
        <>
          <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200/80 border-l-2 border-l-[#1E3A34] bg-emerald-50/60 px-4 py-3 text-sm text-[#1E3A34]">
            <Lock className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-medium">Documento clínico imutável</p>
              <p className="mt-0.5 text-xs text-[#1E3A34]/85">
                Assinado e finalizado em{" "}
                <span className="tabular-nums">
                  {formatarDataHora(evolucao.finalizado_em)}
                </span>
                . Correções ou complementos posteriores devem ser registrados
                como retificação vinculada.
              </p>
            </div>
          </div>

          <article className="overflow-hidden rounded-lg border border-[#E5E5E0] bg-white">
            <div className="flex flex-col gap-3 border-b border-[#E5E5E0] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xs font-medium tracking-wide text-[#71717A] uppercase">
                  Registro final
                </h2>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  {evolucao.evolucao_retificada_id
                    ? `Motivo informado: ${evolucao.anotacoes_brutas || "Retificação de evolução clínica."}`
                    : "Documento oficial arquivado no prontuário."}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  onClick={() => void handleExportarPdf()}
                  disabled={exportandoPdf}
                  className="h-9 rounded-md bg-[#1E3A34] px-3.5 text-sm font-medium text-white hover:bg-[#162B26]"
                >
                  {exportandoPdf ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Download className="size-4" />
                  )}
                  {exportandoPdf ? "Exportando..." : "Exportar PDF"}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={abrirModalRetificacao}
                  className="h-9 rounded-md border-[#E5E5E0] bg-white px-3.5 text-sm font-medium text-[#18181B] hover:bg-[#FAFAF8]"
                >
                  <GitBranch className="size-4 text-[#52525B]" />
                  Emitir retificação
                </Button>
              </div>
            </div>

            <div className="px-6 py-6 sm:px-8">
              <div className="max-w-prose whitespace-pre-wrap text-[15px] leading-7 text-[#18181B]">
                {evolucao.texto_final || "Sem conteúdo final registrado."}
              </div>
            </div>
          </article>

          {/* Histórico cronológico de retificações */}
          <section className="overflow-hidden rounded-lg border border-[#E5E5E0] bg-white">
            <div className="border-b border-[#E5E5E0] px-6 py-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#18181B]">
                  Retificações vinculadas
                </h2>
                <span className="text-xs tabular-nums text-[#71717A]">
                  {retificacoes.length}{" "}
                  {retificacoes.length === 1 ? "registro" : "registros"}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#71717A]">
                Adendos e correções emitidos em ordem cronológica sem alterar o
                documento original.
              </p>
            </div>

            {retificacoes.length === 0 ? (
              <div className="px-6 py-8 text-sm text-[#71717A]">
                Nenhuma retificação emitida para esta evolução.
              </div>
            ) : (
              <ol className="divide-y divide-[#E5E5E0]">
                {retificacoes.map((retif, index) => (
                  <li key={retif.id} className="space-y-2.5 px-6 py-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold tracking-wide text-[#18181B] uppercase">
                        Retificação #{index + 1}
                      </span>
                      <span className="text-xs tabular-nums text-[#71717A]">
                        Emitida em{" "}
                        {formatarDataHora(
                          retif.finalizado_em ?? retif.created_at
                        )}
                      </span>
                    </div>

                    {retif.anotacoes_brutas && (
                      <p className="text-xs text-[#52525B]">
                        <span className="font-medium text-[#71717A]">
                          Motivo:
                        </span>{" "}
                        {retif.anotacoes_brutas}
                      </p>
                    )}

                    <p className="max-w-prose whitespace-pre-wrap text-sm leading-7 text-[#18181B]">
                      {retif.texto_final}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      )}

      {/* Modal de confirmação de finalização */}
      {confirmarFinalizarAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/30 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-confirmar-finalizacao"
        >
          <div className="w-full max-w-md rounded-lg border border-[#E5E5E0] bg-white">
            <div className="border-b border-[#E5E5E0] px-5 py-4">
              <h2
                id="titulo-confirmar-finalizacao"
                className="font-serif text-lg font-semibold text-[#18181B]"
              >
                Finalizar evolução clínica?
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
                Ao confirmar, este documento será assinado e se tornará
                permanente e imutável no prontuário. Correções futuras deverão
                ser feitas por meio de retificação.
              </p>
            </div>
            <div className="flex justify-end gap-2 px-5 py-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmarFinalizarAberto(false)}
                disabled={finalizando}
                className="rounded-md border-[#E5E5E0] bg-white text-[#52525B] hover:bg-[#FAFAF8] hover:text-[#18181B]"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={() => void handleConfirmarFinalizar()}
                disabled={finalizando}
                className="rounded-md bg-[#1E3A34] text-white hover:bg-[#162B26]"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/30 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-emitir-retificacao"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#E5E5E0] bg-white">
            <div className="flex items-start justify-between gap-4 border-b border-[#E5E5E0] px-5 py-4">
              <div>
                <h2
                  id="titulo-emitir-retificacao"
                  className="font-serif text-lg font-semibold text-[#18181B]"
                >
                  Emitir retificação
                </h2>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  Um novo registro imutável será criado e vinculado a esta
                  evolução original.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalRetificarAberto(false)}
                className="rounded-md p-1 text-[#71717A] transition-colors hover:bg-[#F7F7F5] hover:text-[#18181B]"
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleEmitirRetificacao} className="space-y-4 p-5">
              {erroRetificacao && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-[#B42318]/25 bg-[#FEF3F2] px-3 py-2 text-sm text-[#B42318]"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{erroRetificacao}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="motivo-retificacao"
                  className="text-xs font-medium text-[#52525B]"
                >
                  Motivo da retificação (opcional)
                </label>
                <Input
                  id="motivo-retificacao"
                  placeholder="Ex.: Correção de data ou complemento de conduta"
                  value={motivoRetificacao}
                  onChange={(e) => setMotivoRetificacao(e.target.value)}
                  disabled={retificando}
                  className="rounded-md border-[#E5E5E0] bg-white focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="texto-retificacao"
                  className="text-xs font-medium text-[#52525B]"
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
                  className="rounded-md border-[#E5E5E0] bg-white leading-relaxed focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E5E5E0] pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalRetificarAberto(false)}
                  disabled={retificando}
                  className="rounded-md border-[#E5E5E0] bg-white text-[#52525B] hover:bg-[#FAFAF8] hover:text-[#18181B]"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={retificando}
                  className="rounded-md bg-[#1E3A34] text-white hover:bg-[#162B26]"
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
        <div className="mx-auto flex max-w-5xl items-center justify-center py-20 text-sm text-[#71717A]">
          <Loader2 className="mr-2 size-4 animate-spin" />
          Carregando evolução clínica...
        </div>
      }
    >
      <EvolucaoDetalheContent />
    </Suspense>
  );
}
