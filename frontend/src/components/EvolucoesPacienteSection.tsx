"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ChevronRight,
  Clock,
  FileCheck2,
  FileEdit,
  FileText,
  GitBranch,
  Loader2,
  Plus,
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
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { agendamentosService } from "@/services/agendamentos";
import { evolucaoService } from "@/services/evolucao";
import type {
  Agendamento,
  Evolucao,
  FormatoDocumento,
  StatusDocumento,
} from "@/types/api";

const FORMATOS: { value: FormatoDocumento; label: string }[] = [
  { value: "SOAP", label: "SOAP (Subjetivo, Objetivo, Avaliação, Plano)" },
  { value: "DAP", label: "DAP (Dados, Avaliação, Plano)" },
  { value: "LIVRE", label: "LIVRE (Texto corrido revisado)" },
];

const STATUS_FILTRO_OPCOES: { value: StatusDocumento | ""; label: string }[] = [
  { value: "", label: "Todos os status" },
  { value: "Processando", label: "Processando" },
  { value: "Rascunho", label: "Rascunho" },
  { value: "Finalizado", label: "Finalizado" },
  { value: "Erro IA", label: "Erro IA" },
];

const STATUS_BADGE_CLASSES: Record<StatusDocumento, string> = {
  Processando: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
  Rascunho: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  Finalizado: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  "Erro IA": "bg-destructive/10 text-destructive",
};

function formatarDataHora(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(iso));
}

const selectClasses =
  "flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

export function EvolucoesPacienteSection({
  pacienteId,
}: {
  pacienteId: string;
}) {
  const router = useRouter();

  const [evolucoes, setEvolucoes] = useState<Evolucao[]>([]);
  const [agendamentos, setAgendamentos] = useState<Agendamento[]>([]);
  const [filtroStatus, setFiltroStatus] = useState<StatusDocumento | "">("");
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Modal Nova Evolução
  const [modalAberto, setModalAberto] = useState(false);
  const [formato, setFormato] = useState<FormatoDocumento>("SOAP");
  const [agendamentoId, setAgendamentoId] = useState("");
  const [anotacoesBrutas, setAnotacoesBrutas] = useState("");
  const [criando, setCriando] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    evolucaoService
      .listarEvolucoesPaciente(pacienteId, {
        status_documento: filtroStatus || undefined,
        limit: 100,
      })
      .then((lista) => {
        if (!ativo) return;
        setEvolucoes(lista);
        setErro(null);
      })
      .catch((error) => {
        if (!ativo) return;
        if (error instanceof ApiError) {
          setErro(error.detail);
        } else {
          setErro("Não foi possível carregar o histórico de evoluções.");
        }
      })
      .finally(() => {
        if (ativo) setLoading(false);
      });

    return () => {
      ativo = false;
    };
  }, [pacienteId, filtroStatus, reloadKey]);

  useEffect(() => {
    let ativo = true;
    agendamentosService
      .listarAgendamentos({ paciente_id: pacienteId, limit: 100 })
      .then((lista) => {
        if (ativo) setAgendamentos(lista);
      })
      .catch(() => {
        // Opcional para o seletor de vínculo
      });

    return () => {
      ativo = false;
    };
  }, [pacienteId]);

  function abrirModalNova() {
    setFormato("SOAP");
    setAgendamentoId("");
    setAnotacoesBrutas("");
    setErroForm(null);
    setModalAberto(true);
  }

  async function handleCriarEvolucao(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErroForm(null);

    if (!anotacoesBrutas.trim()) {
      setErroForm("Insira as anotações brutas da sessão antes de continuar.");
      return;
    }

    setCriando(true);
    try {
      const nova = await evolucaoService.criarEvolucao({
        paciente_id: pacienteId,
        agendamento_id: agendamentoId || null,
        anotacoes_brutas: anotacoesBrutas.trim(),
        formato_documento: formato,
      });
      setModalAberto(false);
      router.push(`/evolucoes/${nova.id}`);
    } catch (error) {
      if (error instanceof ApiError) {
        setErroForm(error.detail);
      } else {
        setErroForm("Não foi possível iniciar a geração da evolução.");
      }
    } finally {
      setCriando(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <FileText className="size-4 text-muted-foreground" />
            Evoluções Clínicas
          </CardTitle>
          <CardDescription>
            Histórico cronológico de sessões, rascunhos assistidos por IA,
            assinaturas e retificações.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filtrar evoluções por status"
            className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            value={filtroStatus}
            onChange={(e) => {
              setLoading(true);
              setFiltroStatus(e.target.value as StatusDocumento | "");
            }}
          >
            {STATUS_FILTRO_OPCOES.map((opt) => (
              <option key={opt.value || "todos"} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <Button type="button" size="sm" onClick={abrirModalNova}>
            <Plus className="size-4" />
            Nova Evolução
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {erro && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              <span>{erro}</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setLoading(true);
                setReloadKey((k) => k + 1);
              }}
            >
              Tentar novamente
            </Button>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" />
            Carregando evoluções...
          </div>
        ) : evolucoes.length === 0 ? (
          <div className="rounded-lg border border-dashed bg-muted/20 px-6 py-10 text-center">
            <p className="text-sm font-medium">
              Nenhuma evolução clínica registrada
              {filtroStatus ? ` com status "${filtroStatus}"` : ""}.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Crie uma nova evolução para estruturar as anotações da sessão com
              apoio da IA.
            </p>
            {!filtroStatus && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={abrirModalNova}
              >
                <Sparkles className="size-4" />
                Registrar primeira evolução
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {evolucoes.map((ev) => {
              const previa =
                ev.texto_final ||
                ev.rascunho_ia ||
                ev.anotacoes_brutas ||
                "Sem conteúdo registrado.";

              return (
                <Link
                  key={ev.id}
                  href={`/evolucoes/${ev.id}`}
                  className="group flex flex-col gap-2 rounded-xl border bg-background p-4 transition-colors hover:border-foreground/25 hover:bg-muted/20 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[ev.status_documento]}`}
                      >
                        {ev.status_documento === "Processando" && (
                          <Loader2 className="size-3 animate-spin" />
                        )}
                        {ev.status_documento === "Finalizado" && (
                          <FileCheck2 className="size-3" />
                        )}
                        {ev.status_documento === "Rascunho" && (
                          <FileEdit className="size-3" />
                        )}
                        {ev.status_documento === "Erro IA" && (
                          <AlertCircle className="size-3" />
                        )}
                        {ev.status_documento}
                      </span>

                      <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {ev.formato_documento}
                      </span>

                      {ev.evolucao_retificada_id && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/10 px-2 py-0.5 text-xs font-medium text-violet-700 dark:text-violet-400">
                          <GitBranch className="size-3" />
                          Retificação
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="size-3" />
                        {formatarDataHora(ev.created_at)}
                      </span>
                    </div>

                    <p className="line-clamp-2 text-sm text-muted-foreground">
                      {previa}
                    </p>
                  </div>

                  <span className="inline-flex shrink-0 items-center text-xs font-medium text-foreground group-hover:translate-x-0.5 transition-transform">
                    Abrir
                    <ChevronRight className="ml-0.5 size-3.5" />
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </CardContent>

      {/* Modal Nova Evolução */}
      {modalAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-nova-evolucao"
        >
          <Card className="w-full max-w-xl shadow-lg">
            <CardHeader className="flex flex-row items-start justify-between gap-4 border-b pb-4">
              <div>
                <CardTitle id="titulo-nova-evolucao" className="text-lg">
                  Nova Evolução Clínica
                </CardTitle>
                <CardDescription>
                  As anotações são salvas de forma criptografada e o rascunho é
                  gerado em segundo plano pela IA.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setModalAberto(false)}
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </Button>
            </CardHeader>

            <form onSubmit={handleCriarEvolucao}>
              <CardContent className="space-y-4 pt-4">
                {erroForm && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <span>{erroForm}</span>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="formato-evolucao"
                      className="text-sm font-medium"
                    >
                      Formato do documento
                    </label>
                    <select
                      id="formato-evolucao"
                      className={selectClasses}
                      value={formato}
                      onChange={(e) =>
                        setFormato(e.target.value as FormatoDocumento)
                      }
                      disabled={criando}
                    >
                      {FORMATOS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="agendamento-evolucao"
                      className="text-sm font-medium"
                    >
                      Vincular a agendamento (opcional)
                    </label>
                    <select
                      id="agendamento-evolucao"
                      className={selectClasses}
                      value={agendamentoId}
                      onChange={(e) => setAgendamentoId(e.target.value)}
                      disabled={criando}
                    >
                      <option value="">Sem vínculo com agendamento</option>
                      {agendamentos.map((ag) => (
                        <option key={ag.id} value={ag.id}>
                          {formatarDataHora(ag.data_hora_inicio)} ({ag.status})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="anotacoes-brutas"
                    className="text-sm font-medium"
                  >
                    Anotações brutas da sessão *
                  </label>
                  <Textarea
                    id="anotacoes-brutas"
                    rows={6}
                    placeholder="Registre de forma livre os pontos principais observados e relatados na sessão..."
                    value={anotacoesBrutas}
                    onChange={(e) => setAnotacoesBrutas(e.target.value)}
                    disabled={criando}
                    required
                  />
                </div>

                <div className="flex justify-end gap-2 border-t pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setModalAberto(false)}
                    disabled={criando}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={criando}>
                    {criando ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Enviando...
                      </>
                    ) : (
                      <>
                        <Sparkles className="size-4" />
                        Gerar com IA
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </form>
          </Card>
        </div>
      )}
    </Card>
  );
}
