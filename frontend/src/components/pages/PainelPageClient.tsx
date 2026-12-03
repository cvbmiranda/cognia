"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CalendarCheck2,
  ChevronRight,
  ClipboardList,
  Clock,
  FileCheck2,
  FileEdit,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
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
import { ApiError } from "@/lib/api";
import { relatoriosService } from "@/services/relatorios";
import type { FormatoDocumento, RelatorioResumo } from "@/types/api";

const FORMATOS_ORDEM: FormatoDocumento[] = ["SOAP", "DAP", "LIVRE"];

function formatarDataHora(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(iso));
}

function formatarPercentual(valor: number | null): string {
  if (valor === null) return "—";
  return `${valor.toFixed(1).replace(".", ",")}%`;
}

export default function PainelPageClient() {
  const [resumo, setResumo] = useState<RelatorioResumo | null>(null);
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let ativo = true;
    relatoriosService
      .obterResumoRelatorio({
        data_inicio: dataInicio
          ? new Date(`${dataInicio}T00:00:00`).toISOString()
          : undefined,
        data_fim: dataFim
          ? new Date(`${dataFim}T23:59:59`).toISOString()
          : undefined,
      })
      .then((dados) => {
        if (!ativo) return;
        setResumo(dados);
        setErro(null);
      })
      .catch((error) => {
        if (!ativo) return;
        if (error instanceof ApiError) {
          setErro(error.detail);
        } else {
          setErro("Não foi possível carregar o painel clínico.");
        }
      })
      .finally(() => {
        if (ativo) setLoading(false);
      });

    return () => {
      ativo = false;
    };
  }, [dataInicio, dataFim, reloadKey]);

  const temFiltro = Boolean(dataInicio || dataFim);

  function limparFiltros() {
    setLoading(true);
    setDataInicio("");
    setDataFim("");
  }

  function tentarNovamente() {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }

  const totalPendencias = resumo
    ? resumo.pendencias.sessoes_sem_evolucao.length +
      resumo.pendencias.evolucoes_pendentes.length
    : 0;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Painel</h1>
          <p className="text-sm text-muted-foreground">
            Pendências clínicas, indicadores da agenda e uso da IA no período.
          </p>
        </div>

        {/* Filtro de período */}
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <label
              htmlFor="painel-de"
              className="text-xs font-medium text-muted-foreground"
            >
              De
            </label>
            <Input
              id="painel-de"
              type="date"
              className="w-40"
              value={dataInicio}
              onChange={(e) => {
                setLoading(true);
                setDataInicio(e.target.value);
              }}
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="painel-ate"
              className="text-xs font-medium text-muted-foreground"
            >
              Até
            </label>
            <Input
              id="painel-ate"
              type="date"
              className="w-40"
              value={dataFim}
              onChange={(e) => {
                setLoading(true);
                setDataFim(e.target.value);
              }}
            />
          </div>

          {temFiltro && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={limparFiltros}
              title="Limpar período"
              aria-label="Limpar período"
            >
              <RotateCcw className="size-4" />
            </Button>
          )}
        </div>
      </div>

      {erro && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{erro}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={tentarNovamente}
          >
            Tentar novamente
          </Button>
        </div>
      )}

      {loading && !resumo ? (
        <div className="flex items-center justify-center rounded-xl border bg-card py-16 text-sm text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin" />
          Carregando indicadores...
        </div>
      ) : resumo ? (
        <>
          {/* Cards de métricas no topo */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>Pendências totais</span>
                  <ClipboardList className="size-4 text-muted-foreground" />
                </CardDescription>
                <CardTitle className="text-2xl font-semibold tabular-nums">
                  {totalPendencias}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {resumo.pendencias.sessoes_sem_evolucao.length} sessões e{" "}
                {resumo.pendencias.evolucoes_pendentes.length} evoluções em
                aberto
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>Sessões concluídas</span>
                  <CalendarCheck2 className="size-4 text-muted-foreground" />
                </CardDescription>
                <CardTitle className="text-2xl font-semibold tabular-nums">
                  {resumo.agenda.concluido}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Comparecimento:{" "}
                <span className="font-medium text-foreground">
                  {formatarPercentual(resumo.agenda.taxa_comparecimento)}
                </span>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>Evoluções finalizadas</span>
                  <FileCheck2 className="size-4 text-muted-foreground" />
                </CardDescription>
                <CardTitle className="text-2xl font-semibold tabular-nums">
                  {resumo.uso_ia.total_finalizadas}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                De {resumo.uso_ia.total_evolucoes} evolução(ões) registrada(s)
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between">
                  <span>Média de edição da IA</span>
                  <SlidersHorizontal className="size-4 text-muted-foreground" />
                </CardDescription>
                <CardTitle className="text-2xl font-semibold tabular-nums">
                  {formatarPercentual(resumo.uso_ia.media_taxa_edicao_ia)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Alteração média entre rascunho e texto final
              </CardContent>
            </Card>
          </div>

          {/* Listas de pendências */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Sessões concluídas sem evolução finalizada
                </CardTitle>
                <CardDescription>
                  Atendimentos concluídos que ainda aguardam evolução assinada.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {resumo.pendencias.sessoes_sem_evolucao.length === 0 ? (
                  <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                    Nenhuma sessão concluída pendente no período.
                  </p>
                ) : (
                  <div className="divide-y rounded-lg border">
                    {resumo.pendencias.sessoes_sem_evolucao.map((item) => (
                      <Link
                        key={item.agendamento_id}
                        href={`/pacientes/${item.paciente_id}`}
                        className="flex items-center justify-between gap-3 px-3.5 py-3 transition-colors hover:bg-muted/40"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {item.paciente_nome}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock className="size-3" />
                            {formatarDataHora(item.data_hora_inicio)}
                          </p>
                        </div>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Evoluções em aberto
                </CardTitle>
                <CardDescription>
                  Registros em Rascunho ou Erro IA aguardando revisão e
                  assinatura.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {resumo.pendencias.evolucoes_pendentes.length === 0 ? (
                  <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                    Nenhuma evolução em aberto no período.
                  </p>
                ) : (
                  <div className="divide-y rounded-lg border">
                    {resumo.pendencias.evolucoes_pendentes.map((item) => (
                      <Link
                        key={item.evolucao_id}
                        href={`/evolucoes/${item.evolucao_id}`}
                        className="flex items-center justify-between gap-3 px-3.5 py-3 transition-colors hover:bg-muted/40"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-medium">
                              {item.paciente_nome}
                            </p>
                            <span
                              className={
                                item.status_documento === "Erro IA"
                                  ? "inline-flex items-center rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive"
                                  : "inline-flex items-center rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400"
                              }
                            >
                              {item.status_documento}
                            </span>
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                              {item.formato_documento}
                            </span>
                          </div>
                          <p className="flex items-center gap-1 text-xs text-muted-foreground">
                            <FileEdit className="size-3" />
                            Criada em {formatarDataHora(item.criado_em)}
                          </p>
                        </div>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Uso por formato + Resumo da agenda */}
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Uso por formato</CardTitle>
                <CardDescription>
                  Distribuição das evoluções geradas no período.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {FORMATOS_ORDEM.map((formato) => {
                  const qtd = resumo.uso_ia.por_formato[formato] ?? 0;
                  const pct =
                    resumo.uso_ia.total_evolucoes > 0
                      ? Math.round((qtd / resumo.uso_ia.total_evolucoes) * 100)
                      : 0;
                  return (
                    <div key={formato} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium">{formato}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {qtd} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Resumo da agenda</CardTitle>
                <CardDescription>
                  Total de {resumo.agenda.total} agendamento(s) no período.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-lg border p-3">
                    <dt className="text-xs text-muted-foreground">Agendado</dt>
                    <dd className="mt-1 text-lg font-semibold tabular-nums">
                      {resumo.agenda.agendado}
                    </dd>
                  </div>
                  <div className="rounded-lg border p-3">
                    <dt className="text-xs text-muted-foreground">Concluído</dt>
                    <dd className="mt-1 text-lg font-semibold tabular-nums">
                      {resumo.agenda.concluido}
                    </dd>
                  </div>
                  <div className="rounded-lg border p-3">
                    <dt className="text-xs text-muted-foreground">Cancelado</dt>
                    <dd className="mt-1 text-lg font-semibold tabular-nums">
                      {resumo.agenda.cancelado}
                    </dd>
                  </div>
                  <div className="rounded-lg border p-3">
                    <dt className="text-xs text-muted-foreground">Falta</dt>
                    <dd className="mt-1 text-lg font-semibold tabular-nums">
                      {resumo.agenda.falta}
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
