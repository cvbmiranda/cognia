"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck2,
  FileCheck2,
  RotateCcw,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api";
import {
  FORMATOS_ORDEM,
  obterRotuloFormato,
  obterRotuloFormatoCompleto,
} from "@/lib/formatos";
import { relatoriosService } from "@/services/relatorios";
import type { RelatorioResumo } from "@/types/api";

function formatarDataHora(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function formatarPercentual(valor: number | null): string {
  if (valor === null) return "—";
  return `${valor.toFixed(1).replace(".", ",")}%`;
}

const dateInputClasses =
  "h-9 w-36 rounded-[10px] border-[var(--border-strong)] bg-[var(--surface)] text-xs tabular-nums text-[var(--text-1)] focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] focus-visible:ring-0";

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
    <div className="mx-auto max-w-[1400px] space-y-6">
      {/* Cabeçalho e filtro de período */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[30px] leading-tight font-semibold tracking-[-0.02em] text-[var(--text-1)]">
            Painel
          </h1>
          <p className="mt-1 text-sm text-[var(--text-2)]">
            Pendências clínicas, indicadores da agenda e uso da IA no período.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          <div className="space-y-1">
            <label
              htmlFor="painel-de"
              className="block text-xs font-medium text-[var(--text-3)]"
            >
              De
            </label>
            <Input
              id="painel-de"
              type="date"
              className={dateInputClasses}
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
              className="block text-xs font-medium text-[var(--text-3)]"
            >
              Até
            </label>
            <Input
              id="painel-ate"
              type="date"
              className={dateInputClasses}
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
              variant="ghost"
              size="sm"
              onClick={limparFiltros}
              className="h-9 rounded-[10px] px-3 text-xs"
            >
              <RotateCcw className="size-3.5" strokeWidth={1.75} />
              Limpar
            </Button>
          )}
        </div>
      </div>

      {erro && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-4 py-3 text-sm text-[var(--danger)]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{erro}</span>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="rounded-[10px]"
            onClick={tentarNovamente}
          >
            Tentar novamente
          </Button>
        </div>
      )}

      {loading && !resumo ? (
        <div className="space-y-6" aria-busy="true">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="space-y-2.5 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-5"
              >
                <div className="h-3 w-28 animate-pulse rounded bg-[var(--surface-2)]" />
                <div className="h-8 w-16 animate-pulse rounded bg-[var(--surface-2)]" />
                <div className="h-3 w-36 animate-pulse rounded bg-[var(--surface-2)]" />
              </div>
            ))}
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="h-56 animate-pulse rounded-[14px] border border-[var(--border)] bg-[var(--surface)]" />
            <div className="h-56 animate-pulse rounded-[14px] border border-[var(--border)] bg-[var(--surface)]" />
          </div>
        </div>
      ) : resumo ? (
        <>
          {/* Grade de KPIs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-5">
              <p className="text-xs font-medium text-[var(--text-3)]">
                Pendências totais
              </p>
              <p className="mt-2 font-display text-[30px] leading-none font-bold tabular-nums text-[var(--text-1)]">
                {totalPendencias}
              </p>
              <p className="mt-2 text-xs tabular-nums text-[var(--text-2)]">
                {resumo.pendencias.sessoes_sem_evolucao.length} sessões ·{" "}
                {resumo.pendencias.evolucoes_pendentes.length} evoluções
              </p>
            </div>

            <div className="rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-5">
              <p className="text-xs font-medium text-[var(--text-3)]">
                Sessões concluídas
              </p>
              <p className="mt-2 font-display text-[30px] leading-none font-bold tabular-nums text-[var(--text-1)]">
                {resumo.agenda.concluido}
              </p>
              <p className="mt-2 text-xs text-[var(--text-2)]">
                Comparecimento:{" "}
                <span className="font-semibold tabular-nums text-[var(--text-1)]">
                  {formatarPercentual(resumo.agenda.taxa_comparecimento)}
                </span>
              </p>
            </div>

            <div className="rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-5">
              <p className="text-xs font-medium text-[var(--text-3)]">
                Evoluções finalizadas
              </p>
              <p className="mt-2 font-display text-[30px] leading-none font-bold tabular-nums text-[var(--text-1)]">
                {resumo.uso_ia.total_finalizadas}
              </p>
              <p className="mt-2 text-xs tabular-nums text-[var(--text-2)]">
                De {resumo.uso_ia.total_evolucoes} registrada(s)
              </p>
            </div>

            <div className="rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-5">
              <p className="text-xs font-medium text-[var(--text-3)]">
                Média de edição da IA
              </p>
              <p className="mt-2 font-display text-[30px] leading-none font-bold tabular-nums text-[var(--text-1)]">
                {formatarPercentual(resumo.uso_ia.media_taxa_edicao_ia)}
              </p>
              <p className="mt-2 text-xs text-[var(--text-2)]">
                Diferença entre rascunho e final
              </p>
            </div>
          </div>

          {/* Listas de pendências */}
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
              <div className="border-b border-[var(--border)] px-5 py-4">
                <h2 className="font-display text-sm font-semibold text-[var(--text-1)]">
                  Sessões concluídas sem evolução finalizada
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-3)]">
                  Atendimentos concluídos que ainda aguardam registro assinado.
                </p>
              </div>

              {resumo.pendencias.sessoes_sem_evolucao.length === 0 ? (
                <div className="flex flex-col items-center px-6 py-10 text-center">
                  <div className="flex size-10 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--primary)]">
                    <CalendarCheck2 className="size-5" strokeWidth={1.5} />
                  </div>
                  <p className="mt-3 text-sm font-medium text-[var(--text-1)]">
                    Nenhuma sessão pendente no período
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-[var(--text-3)]">
                    Todas as sessões concluídas já possuem evolução finalizada.
                  </p>
                  <Link
                    href="/agendamentos"
                    className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--primary)] transition-colors hover:bg-[var(--surface-2)]"
                  >
                    Ver agenda
                    <ArrowRight className="size-3.5" strokeWidth={1.75} />
                  </Link>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--text-3)]">
                        <th className="px-4 py-2.5 font-medium">Paciente</th>
                        <th className="px-4 py-2.5 font-medium">Sessão</th>
                        <th className="px-4 py-2.5 text-right font-medium">
                          Ação
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {resumo.pendencias.sessoes_sem_evolucao.map((item) => (
                        <tr
                          key={item.agendamento_id}
                          className="transition-colors hover:bg-[var(--surface-2)]"
                        >
                          <td className="px-4 py-3 font-medium text-[var(--text-1)]">
                            {item.paciente_nome}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-xs tabular-nums text-[var(--text-2)]">
                            {formatarDataHora(item.data_hora_inicio)}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <Link
                              href={`/pacientes/${item.paciente_id}`}
                              className="text-xs font-semibold text-[var(--primary)] underline-offset-4 hover:underline"
                            >
                              Abrir prontuário
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
              <div className="border-b border-[var(--border)] px-5 py-4">
                <h2 className="font-display text-sm font-semibold text-[var(--text-1)]">
                  Evoluções em aberto
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-3)]">
                  Documentos em Rascunho ou Erro IA aguardando revisão.
                </p>
              </div>

              {resumo.pendencias.evolucoes_pendentes.length === 0 ? (
                <div className="flex flex-col items-center px-6 py-10 text-center">
                  <div className="flex size-10 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--primary)]">
                    <FileCheck2 className="size-5" strokeWidth={1.5} />
                  </div>
                  <p className="mt-3 text-sm font-medium text-[var(--text-1)]">
                    Nenhuma evolução em aberto
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-[var(--text-3)]">
                    Não há rascunhos pendentes de revisão ou assinatura neste
                    período.
                  </p>
                  <Link
                    href="/pacientes"
                    className="mt-4 inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--primary)] transition-colors hover:bg-[var(--surface-2)]"
                  >
                    Ir para pacientes
                    <ArrowRight className="size-3.5" strokeWidth={1.75} />
                  </Link>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--text-3)]">
                        <th className="px-4 py-2.5 font-medium">Paciente</th>
                        <th className="px-4 py-2.5 font-medium">Status</th>
                        <th className="px-4 py-2.5 text-right font-medium">
                          Ação
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {resumo.pendencias.evolucoes_pendentes.map((item) => (
                        <tr
                          key={item.evolucao_id}
                          className="transition-colors hover:bg-[var(--surface-2)]"
                        >
                          <td className="px-4 py-3">
                            <p className="font-medium text-[var(--text-1)]">
                              {item.paciente_nome}
                            </p>
                            <p className="text-[11px] tabular-nums text-[var(--text-3)]">
                              {obterRotuloFormato(item.formato_documento)} ·{" "}
                              {formatarDataHora(item.criado_em)}
                            </p>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={
                                item.status_documento === "Erro IA"
                                  ? "inline-flex items-center rounded-[7px] bg-[var(--danger-bg)] px-2 py-0.5 text-xs font-medium text-[var(--danger)]"
                                  : "inline-flex items-center rounded-[7px] bg-[var(--warning-bg)] px-2 py-0.5 text-xs font-medium text-[var(--warning)]"
                              }
                            >
                              {item.status_documento}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <Link
                              href={`/evolucoes/${item.evolucao_id}`}
                              className="text-xs font-semibold text-[var(--primary)] underline-offset-4 hover:underline"
                            >
                              Revisar
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Uso por formato e Resumo da agenda */}
          <div className="grid gap-5 md:grid-cols-2">
            <section className="rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-5">
              <div className="mb-4">
                <h2 className="font-display text-sm font-semibold text-[var(--text-1)]">
                  Uso por formato
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-3)]">
                  Distribuição das evoluções geradas no período.
                </p>
              </div>

              <div className="space-y-4">
                {FORMATOS_ORDEM.map((formato) => {
                  const qtd = resumo.uso_ia.por_formato[formato] ?? 0;
                  const pct =
                    resumo.uso_ia.total_evolucoes > 0
                      ? Math.round((qtd / resumo.uso_ia.total_evolucoes) * 100)
                      : 0;
                  return (
                    <div key={formato} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--text-1)]">
                          {obterRotuloFormatoCompleto(formato)}
                        </span>
                        <span className="tabular-nums text-[var(--text-2)]">
                          {qtd} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                        <div
                          className="h-full rounded-full bg-[var(--primary)] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
              <div className="flex items-baseline justify-between border-b border-[var(--border)] px-5 py-4">
                <div>
                  <h2 className="font-display text-sm font-semibold text-[var(--text-1)]">
                    Resumo da agenda
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-3)]">
                    Distribuição por status no período selecionado.
                  </p>
                </div>
                <span className="text-xs font-medium tabular-nums text-[var(--text-2)]">
                  {resumo.agenda.total} total
                </span>
              </div>

              <dl className="divide-y divide-[var(--border)] text-sm">
                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-[7px] bg-[var(--info-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--info)]">
                      <span
                        className="size-1.5 rounded-full bg-[var(--info)]"
                        aria-hidden="true"
                      />
                      Agendado
                    </span>
                  </dt>
                  <dd className="font-semibold tabular-nums text-[var(--text-1)]">
                    {resumo.agenda.agendado}
                  </dd>
                </div>

                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-[7px] bg-[var(--success-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--success)]">
                      <span
                        className="size-1.5 rounded-full bg-[var(--success)]"
                        aria-hidden="true"
                      />
                      Concluído
                    </span>
                  </dt>
                  <dd className="font-semibold tabular-nums text-[var(--text-1)]">
                    {resumo.agenda.concluido}
                  </dd>
                </div>

                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-[7px] bg-[var(--neutral-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--neutral-badge)]">
                      <span
                        className="size-1.5 rounded-full bg-[var(--neutral-badge)]"
                        aria-hidden="true"
                      />
                      Cancelado
                    </span>
                  </dt>
                  <dd className="font-semibold tabular-nums text-[var(--text-1)]">
                    {resumo.agenda.cancelado}
                  </dd>
                </div>

                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-[7px] bg-[var(--danger-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--danger)]">
                      <span
                        className="size-1.5 rounded-full bg-[var(--danger)]"
                        aria-hidden="true"
                      />
                      Falta
                    </span>
                  </dt>
                  <dd className="font-semibold tabular-nums text-[var(--text-1)]">
                    {resumo.agenda.falta}
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
