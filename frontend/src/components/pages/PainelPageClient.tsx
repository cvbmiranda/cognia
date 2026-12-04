"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api";
import { relatoriosService } from "@/services/relatorios";
import type { FormatoDocumento, RelatorioResumo } from "@/types/api";

const FORMATOS_ORDEM: FormatoDocumento[] = ["SOAP", "DAP", "LIVRE"];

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
      {/* Cabeçalho e filtro de período */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#18181B]">
            Painel
          </h1>
          <p className="mt-1 text-sm text-[#52525B]">
            Pendências clínicas, indicadores da agenda e uso da IA no período.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <label
              htmlFor="painel-de"
              className="block text-xs font-medium text-[#71717A]"
            >
              De
            </label>
            <Input
              id="painel-de"
              type="date"
              className="h-9 w-36 rounded-md border-[#E5E5E0] bg-white text-xs tabular-nums text-[#18181B] focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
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
              className="block text-xs font-medium text-[#71717A]"
            >
              Até
            </label>
            <Input
              id="painel-ate"
              type="date"
              className="h-9 w-36 rounded-md border-[#E5E5E0] bg-white text-xs tabular-nums text-[#18181B] focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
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
              size="sm"
              onClick={limparFiltros}
              className="h-9 rounded-md border-[#E5E5E0] bg-white px-2.5 text-xs text-[#52525B] hover:bg-[#FAFAF8] hover:text-[#18181B]"
            >
              <RotateCcw className="size-3.5" />
              Limpar
            </Button>
          )}
        </div>
      </div>

      {erro && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#B42318]/25 bg-white px-4 py-3 text-sm text-[#B42318]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span>{erro}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-md border-[#E5E5E0] bg-white text-[#18181B] hover:bg-[#FAFAF8]"
            onClick={tentarNovamente}
          >
            Tentar novamente
          </Button>
        </div>
      )}

      {loading && !resumo ? (
        <div className="space-y-6" aria-busy="true">
          <div className="grid grid-cols-1 divide-y divide-[#E5E5E0] rounded-lg border border-[#E5E5E0] bg-white sm:grid-cols-2 md:grid-cols-4 md:divide-x md:divide-y-0">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2 p-5">
                <div className="h-3 w-28 animate-pulse rounded bg-[#F2F2EE]" />
                <div className="h-7 w-16 animate-pulse rounded bg-[#F2F2EE]" />
                <div className="h-3 w-36 animate-pulse rounded bg-[#F7F7F5]" />
              </div>
            ))}
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="h-52 animate-pulse rounded-lg border border-[#E5E5E0] bg-white" />
            <div className="h-52 animate-pulse rounded-lg border border-[#E5E5E0] bg-white" />
          </div>
        </div>
      ) : resumo ? (
        <>
          {/* Faixa unificada de indicadores */}
          <div className="grid grid-cols-1 divide-y divide-[#E5E5E0] rounded-lg border border-[#E5E5E0] bg-white sm:grid-cols-2 md:grid-cols-4 md:divide-x md:divide-y-0">
            <div className="p-5">
              <p className="text-xs font-medium text-[#71717A]">
                Pendências totais
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#18181B]">
                {totalPendencias}
              </p>
              <p className="mt-1 text-xs tabular-nums text-[#71717A]">
                {resumo.pendencias.sessoes_sem_evolucao.length} sessões ·{" "}
                {resumo.pendencias.evolucoes_pendentes.length} evoluções
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs font-medium text-[#71717A]">
                Sessões concluídas
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#18181B]">
                {resumo.agenda.concluido}
              </p>
              <p className="mt-1 text-xs text-[#71717A]">
                Comparecimento:{" "}
                <span className="font-medium tabular-nums text-[#18181B]">
                  {formatarPercentual(resumo.agenda.taxa_comparecimento)}
                </span>
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs font-medium text-[#71717A]">
                Evoluções finalizadas
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#18181B]">
                {resumo.uso_ia.total_finalizadas}
              </p>
              <p className="mt-1 text-xs tabular-nums text-[#71717A]">
                De {resumo.uso_ia.total_evolucoes} registrada(s)
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs font-medium text-[#71717A]">
                Média de edição da IA
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-[#18181B]">
                {formatarPercentual(resumo.uso_ia.media_taxa_edicao_ia)}
              </p>
              <p className="mt-1 text-xs text-[#71717A]">
                Diferença entre rascunho e final
              </p>
            </div>
          </div>

          {/* Listas de pendências em tabelas densas */}
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="overflow-hidden rounded-lg border border-[#E5E5E0] bg-white">
              <div className="border-b border-[#E5E5E0] px-4 py-3.5">
                <h2 className="text-sm font-semibold text-[#18181B]">
                  Sessões concluídas sem evolução finalizada
                </h2>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  Atendimentos concluídos que ainda aguardam registro assinado.
                </p>
              </div>

              {resumo.pendencias.sessoes_sem_evolucao.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-[#71717A]">
                  Nenhuma sessão pendente no período.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E5E5E0] bg-[#FAFAF8] text-xs text-[#71717A]">
                        <th className="px-4 py-2 font-medium">Paciente</th>
                        <th className="px-4 py-2 font-medium">Sessão</th>
                        <th className="px-4 py-2 text-right font-medium">
                          Ação
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E5E0]">
                      {resumo.pendencias.sessoes_sem_evolucao.map((item) => (
                        <tr
                          key={item.agendamento_id}
                          className="transition-colors hover:bg-[#FAFAF8]"
                        >
                          <td className="px-4 py-2.5 font-medium text-[#18181B]">
                            {item.paciente_nome}
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap text-xs tabular-nums text-[#52525B]">
                            {formatarDataHora(item.data_hora_inicio)}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <Link
                              href={`/pacientes/${item.paciente_id}`}
                              className="text-xs font-medium text-[#1E3A34] underline-offset-4 hover:underline"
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

            <section className="overflow-hidden rounded-lg border border-[#E5E5E0] bg-white">
              <div className="border-b border-[#E5E5E0] px-4 py-3.5">
                <h2 className="text-sm font-semibold text-[#18181B]">
                  Evoluções em aberto
                </h2>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  Documentos em Rascunho ou Erro IA aguardando revisão.
                </p>
              </div>

              {resumo.pendencias.evolucoes_pendentes.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-[#71717A]">
                  Nenhuma evolução em aberto no período.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E5E5E0] bg-[#FAFAF8] text-xs text-[#71717A]">
                        <th className="px-4 py-2 font-medium">Paciente</th>
                        <th className="px-4 py-2 font-medium">Status</th>
                        <th className="px-4 py-2 text-right font-medium">
                          Ação
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E5E0]">
                      {resumo.pendencias.evolucoes_pendentes.map((item) => (
                        <tr
                          key={item.evolucao_id}
                          className="transition-colors hover:bg-[#FAFAF8]"
                        >
                          <td className="px-4 py-2.5">
                            <p className="font-medium text-[#18181B]">
                              {item.paciente_nome}
                            </p>
                            <p className="text-[11px] tabular-nums text-[#71717A]">
                              {item.formato_documento} ·{" "}
                              {formatarDataHora(item.criado_em)}
                            </p>
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <span
                              className={
                                item.status_documento === "Erro IA"
                                  ? "inline-flex items-center rounded-full bg-[#FEF3F2] px-2 py-0.5 text-xs font-medium text-[#B42318]"
                                  : "inline-flex items-center rounded-full bg-[#FEF7EC] px-2 py-0.5 text-xs font-medium text-[#9A5B13]"
                              }
                            >
                              {item.status_documento}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <Link
                              href={`/evolucoes/${item.evolucao_id}`}
                              className="text-xs font-medium text-[#1E3A34] underline-offset-4 hover:underline"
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
            <section className="rounded-lg border border-[#E5E5E0] bg-white p-5">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-[#18181B]">
                  Uso por formato
                </h2>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  Distribuição das evoluções geradas no período.
                </p>
              </div>

              <div className="space-y-3.5">
                {FORMATOS_ORDEM.map((formato) => {
                  const qtd = resumo.uso_ia.por_formato[formato] ?? 0;
                  const pct =
                    resumo.uso_ia.total_evolucoes > 0
                      ? Math.round((qtd / resumo.uso_ia.total_evolucoes) * 100)
                      : 0;
                  return (
                    <div key={formato} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#18181B]">
                          {formato}
                        </span>
                        <span className="tabular-nums text-[#52525B]">
                          {qtd} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECECE7]">
                        <div
                          className="h-full rounded-full bg-[#1E3A34] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="overflow-hidden rounded-lg border border-[#E5E5E0] bg-white">
              <div className="flex items-baseline justify-between border-b border-[#E5E5E0] px-5 py-4">
                <div>
                  <h2 className="text-sm font-semibold text-[#18181B]">
                    Resumo da agenda
                  </h2>
                  <p className="mt-0.5 text-xs text-[#71717A]">
                    Distribuição por status no período selecionado.
                  </p>
                </div>
                <span className="text-xs font-medium tabular-nums text-[#52525B]">
                  {resumo.agenda.total} total
                </span>
              </div>

              <dl className="divide-y divide-[#E5E5E0] text-sm">
                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="flex items-center gap-2 text-[#52525B]">
                    <span className="inline-flex rounded-full bg-[#EEF4F7] px-2 py-0.5 text-xs font-medium text-[#24546B]">
                      Agendado
                    </span>
                  </dt>
                  <dd className="font-semibold tabular-nums text-[#18181B]">
                    {resumo.agenda.agendado}
                  </dd>
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="flex items-center gap-2 text-[#52525B]">
                    <span className="inline-flex rounded-full bg-[#F0F2F0] px-2 py-0.5 text-xs font-medium text-[#1E3A34]">
                      Concluído
                    </span>
                  </dt>
                  <dd className="font-semibold tabular-nums text-[#18181B]">
                    {resumo.agenda.concluido}
                  </dd>
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="flex items-center gap-2 text-[#52525B]">
                    <span className="inline-flex rounded-full bg-[#F2F2EE] px-2 py-0.5 text-xs font-medium text-[#71717A]">
                      Cancelado
                    </span>
                  </dt>
                  <dd className="font-semibold tabular-nums text-[#18181B]">
                    {resumo.agenda.cancelado}
                  </dd>
                </div>
                <div className="flex items-center justify-between px-5 py-3">
                  <dt className="flex items-center gap-2 text-[#52525B]">
                    <span className="inline-flex rounded-full bg-[#FEF7EC] px-2 py-0.5 text-xs font-medium text-[#9A5B13]">
                      Falta
                    </span>
                  </dt>
                  <dd className="font-semibold tabular-nums text-[#18181B]">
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
