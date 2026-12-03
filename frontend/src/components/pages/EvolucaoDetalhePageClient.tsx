"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  Download,
  FileCheck2,
  GitBranch,
  Loader2,
  Lock,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  Processando: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
  Rascunho: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  Finalizado: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  "Erro IA": "bg-destructive/10 text-destructive",
};

function formatarDataHora(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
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
      <div className="mx-auto flex max-w-5xl items-center justify-center py-20 text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" />
        Carregando evolução clínica...
      </div>
    );
  }

  if (!evolucao) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <Link
          href="/pacientes"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Voltar para Pacientes
        </Link>

        <Card>
          <CardContent className="flex items-center gap-3 py-10 text-sm text-destructive">
            <AlertCircle className="size-5 shrink-0" />
            <span>{erro ?? "Evolução clínica não encontrada."}</span>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/pacientes/${evolucao.paciente_id}`}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Voltar ao prontuário do paciente
        </Link>

        {evolucao.evolucao_retificada_id && (
          <Link
            href={`/evolucoes/${evolucao.evolucao_retificada_id}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-700 hover:underline dark:text-violet-400"
          >
            <GitBranch className="size-3.5" />
            Ver evolução original retificada
          </Link>
        )}
      </div>

      {/* Cabeçalho */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight">
            {evolucao.evolucao_retificada_id
              ? "Retificação de Evolução Clínica"
              : "Evolução Clínica"}
          </h1>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[evolucao.status_documento]}`}
          >
            {evolucao.status_documento === "Processando" && (
              <Loader2 className="size-3 animate-spin" />
            )}
            {evolucao.status_documento === "Finalizado" && (
              <CheckCircle2 className="size-3" />
            )}
            {evolucao.status_documento === "Erro IA" && (
              <AlertCircle className="size-3" />
            )}
            {evolucao.status_documento}
          </span>

          <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
            {evolucao.formato_documento}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="size-3.5" />
            Criada em {formatarDataHora(evolucao.created_at)}
          </span>
          {evolucao.modelo_ia && (
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="size-3.5" />
              Modelo IA: {evolucao.modelo_ia}
            </span>
          )}
          {evolucao.finalizado_em && (
            <span className="inline-flex items-center gap-1.5">
              <Lock className="size-3.5" />
              Finalizada em {formatarDataHora(evolucao.finalizado_em)}
            </span>
          )}
        </div>
      </div>

      {erro && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      {/* ESTADO: PROCESSANDO */}
      {evolucao.status_documento === "Processando" && (
        <Card className="border-sky-500/30 bg-sky-500/5">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-400">
              <Loader2 className="size-6 animate-spin" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold">
                Gerando rascunho clínico com IA...
              </h2>
              <p className="max-w-md text-sm text-muted-foreground">
                Suas anotações brutas já estão salvas com segurança. Esta tela
                atualiza automaticamente assim que o rascunho ficar pronto.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ESTADO: ERRO IA */}
      {evolucao.status_documento === "Erro IA" && (
        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-5" />
              Falha na geração do rascunho com a IA
            </CardTitle>
            <CardDescription>
              O motor de IA não conseguiu concluir o processamento, mas suas
              anotações originais permanecem intactas. Você pode tentar
              novamente ou redigir e finalizar manualmente abaixo.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-3">
              <label
                htmlFor="formato-retry"
                className="text-xs font-medium text-muted-foreground"
              >
                Formato para reprocessamento:
              </label>
              <select
                id="formato-retry"
                className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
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
                size="sm"
                onClick={() => void handleReprocessar()}
                disabled={reprocessando}
              >
                {reprocessando ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RefreshCw className="size-4" />
                )}
                Tentar novamente
              </Button>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="texto-manual-erro"
                className="text-sm font-medium"
              >
                Redigir evolução manualmente (opcional)
              </label>
              <Textarea
                id="texto-manual-erro"
                rows={8}
                placeholder="Escreva o texto final da evolução clínica caso prefira finalizar sem a IA..."
                value={textoEdicao}
                onChange={(e) => setTextoEdicao(e.target.value)}
              />
              <div className="flex justify-end">
                <Button
                  type="button"
                  onClick={() => setConfirmarFinalizarAberto(true)}
                  disabled={!textoEdicao.trim()}
                >
                  <FileCheck2 className="size-4" />
                  Finalizar Evolução
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ANOTAÇÕES BRUTAS (referência recolhível para Processando, Rascunho e Erro IA) */}
      {evolucao.status_documento !== "Finalizado" && (
        <Card>
          <CardHeader className="pb-2">
            <button
              type="button"
              onClick={() => setMostrarAnotacoes((v) => !v)}
              className="flex w-full items-center justify-between text-left"
            >
              <div>
                <CardTitle className="text-sm">
                  Anotações brutas da sessão (referência)
                </CardTitle>
                <CardDescription>
                  Texto original registrado pelo profissional antes da
                  estruturação.
                </CardDescription>
              </div>
              {mostrarAnotacoes ? (
                <ChevronUp className="size-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="size-4 text-muted-foreground" />
              )}
            </button>
          </CardHeader>
          {mostrarAnotacoes && (
            <CardContent className="whitespace-pre-wrap rounded-lg bg-muted/30 p-4 text-sm leading-relaxed text-muted-foreground">
              {evolucao.anotacoes_brutas || "Sem anotações brutas."}
            </CardContent>
          )}
        </Card>
      )}

      {/* ESTADO: RASCUNHO */}
      {evolucao.status_documento === "Rascunho" && (
        <Card>
          <CardHeader className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="size-4 text-amber-600 dark:text-amber-400" />
                Revisão do Rascunho Clínico
              </CardTitle>
              <CardDescription>
                Revise, edite livremente o texto gerado pela IA e assine para
                finalizar o documento.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Formato para reprocessamento"
                className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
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
              >
                {reprocessando ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RefreshCw className="size-4" />
                )}
                Reprocessar com IA
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-4 pt-4">
            <Textarea
              aria-label="Texto da evolução clínica"
              rows={12}
              className="font-mono text-sm leading-relaxed"
              value={textoEdicao}
              onChange={(e) => setTextoEdicao(e.target.value)}
            />

            <div className="flex justify-end border-t pt-4">
              <Button
                type="button"
                size="lg"
                onClick={() => setConfirmarFinalizarAberto(true)}
                disabled={!textoEdicao.trim()}
              >
                <FileCheck2 className="size-4" />
                Finalizar Evolução
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ESTADO: FINALIZADO */}
      {evolucao.status_documento === "Finalizado" && (
        <>
          <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300">
            <Lock className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-medium">Documento clínico imutável</p>
              <p className="text-xs opacity-90">
                Assinado e finalizado em {formatarDataHora(evolucao.finalizado_em)}
                . Caso precise corrigir ou complementar alguma informação, emita
                uma retificação vinculada.
              </p>
            </div>
          </div>

          <Card>
            <CardHeader className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Texto Final Registrado</CardTitle>
                <CardDescription>
                  {evolucao.evolucao_retificada_id
                    ? `Motivo informado: ${evolucao.anotacoes_brutas || "Retificação de evolução clínica."}`
                    : "Registro oficial salvo no prontuário."}
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleExportarPdf()}
                  disabled={exportandoPdf}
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
                >
                  <GitBranch className="size-4" />
                  Emitir Retificação
                </Button>
              </div>
            </CardHeader>

            <CardContent className="whitespace-pre-wrap pt-4 text-sm leading-relaxed">
              {evolucao.texto_final || "Sem conteúdo final registrado."}
            </CardContent>
          </Card>

          {/* Histórico de retificações */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <GitBranch className="size-4 text-muted-foreground" />
                Retificações vinculadas ({retificacoes.length})
              </CardTitle>
              <CardDescription>
                Adendos e correções emitidos posteriormente sem alterar o
                documento original.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {retificacoes.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhuma retificação emitida para esta evolução.
                </p>
              ) : (
                retificacoes.map((retif, index) => (
                  <div
                    key={retif.id}
                    className="space-y-2 rounded-xl border bg-muted/20 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        Retificação #{index + 1}
                      </span>
                      <span>
                        Emitida em {formatarDataHora(retif.finalizado_em ?? retif.created_at)}
                      </span>
                    </div>
                    {retif.anotacoes_brutas && (
                      <p className="text-xs text-muted-foreground">
                        <strong>Motivo:</strong> {retif.anotacoes_brutas}
                      </p>
                    )}
                    <p className="whitespace-pre-wrap text-sm leading-relaxed">
                      {retif.texto_final}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Modal de confirmação de finalização */}
      {confirmarFinalizarAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-confirmar-finalizacao"
        >
          <Card className="w-full max-w-md shadow-lg">
            <CardHeader>
              <CardTitle
                id="titulo-confirmar-finalizacao"
                className="flex items-center gap-2 text-lg"
              >
                <Lock className="size-4" />
                Finalizar evolução clínica?
              </CardTitle>
              <CardDescription>
                Ao confirmar, este documento será assinado e se tornará
                permanente e imutável no prontuário. Correções futuras deverão
                ser feitas por meio de retificação.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmarFinalizarAberto(false)}
                disabled={finalizando}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={() => void handleConfirmarFinalizar()}
                disabled={finalizando}
              >
                {finalizando ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Finalizando...
                  </>
                ) : (
                  "Confirmar e Finalizar"
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modal Emitir Retificação */}
      {modalRetificarAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-emitir-retificacao"
        >
          <Card className="w-full max-w-lg shadow-lg">
            <CardHeader className="flex flex-row items-start justify-between gap-4 border-b pb-4">
              <div>
                <CardTitle id="titulo-emitir-retificacao" className="text-lg">
                  Emitir Retificação
                </CardTitle>
                <CardDescription>
                  Um novo registro imutável será criado e vinculado a esta
                  evolução original.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setModalRetificarAberto(false)}
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </Button>
            </CardHeader>

            <form onSubmit={handleEmitirRetificacao}>
              <CardContent className="space-y-4 pt-4">
                {erroRetificacao && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <span>{erroRetificacao}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="motivo-retificacao"
                    className="text-sm font-medium"
                  >
                    Motivo da retificação (opcional)
                  </label>
                  <Input
                    id="motivo-retificacao"
                    placeholder="Ex: Correção de data ou complemento de conduta"
                    value={motivoRetificacao}
                    onChange={(e) => setMotivoRetificacao(e.target.value)}
                    disabled={retificando}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="texto-retificacao"
                    className="text-sm font-medium"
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
                    required
                  />
                </div>

                <div className="flex justify-end gap-2 border-t pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setModalRetificarAberto(false)}
                    disabled={retificando}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={retificando}>
                    {retificando ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Registrando...
                      </>
                    ) : (
                      "Registrar Retificação"
                    )}
                  </Button>
                </div>
              </CardContent>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function EvolucaoDetalhePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex max-w-5xl items-center justify-center py-20 text-sm text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin" />
          Carregando evolução clínica...
        </div>
      }
    >
      <EvolucaoDetalheContent />
    </Suspense>
  );
}
