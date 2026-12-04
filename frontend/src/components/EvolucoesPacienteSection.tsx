"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { agendamentosService } from "@/services/agendamentos";
import { evolucaoService } from "@/services/evolucao";
import type {
  Agendamento,
  Evolucao,
  FormatoDocumento,
  StatusAgendamento,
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
  Processando: "bg-sky-50 text-sky-800",
  Rascunho: "bg-amber-50 text-amber-800",
  Finalizado: "bg-[#F0F2F0] text-[#1E3A34]",
  "Erro IA": "bg-[#FEF3F2] text-[#B42318]",
};

const AGENDAMENTO_STATUS_CLASSES: Record<StatusAgendamento, string> = {
  Agendado: "bg-[#F2F2EE] text-[#52525B]",
  Concluido: "bg-[#F0F2F0] text-[#1E3A34]",
  Cancelado: "bg-[#FEF3F2] text-[#B42318]",
  Falta: "bg-amber-50 text-amber-800",
};

const AGENDAMENTO_STATUS_LABEL: Record<StatusAgendamento, string> = {
  Agendado: "Agendado",
  Concluido: "Concluído",
  Cancelado: "Cancelado",
  Falta: "Falta",
};

function formatarDataHora(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

const selectClasses =
  "h-9 w-full rounded-md border border-[#E5E5E0] bg-white px-2.5 text-sm text-[#18181B] outline-none focus-visible:border-[#1E3A34] focus-visible:ring-2 focus-visible:ring-[#1E3A34]/20 disabled:cursor-not-allowed disabled:opacity-50";

interface EvolucoesPacienteSectionProps {
  pacienteId: string;
  modalAbertoExterno?: boolean;
  onAbrirModalExterno?: () => void;
  onFecharModalExterno?: () => void;
}

export function EvolucoesPacienteSection({
  pacienteId,
  modalAbertoExterno,
  onAbrirModalExterno,
  onFecharModalExterno,
}: EvolucoesPacienteSectionProps) {
  const router = useRouter();

  const [evolucoes, setEvolucoes] = useState<Evolucao[]>([]);
  const [agendamentos, setAgendamentos] = useState<Agendamento[]>([]);
  const [filtroStatus, setFiltroStatus] = useState<StatusDocumento | "">("");
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Modal Nova Evolução
  const [modalAbertoInterno, setModalAbertoInterno] = useState(false);
  const [formato, setFormato] = useState<FormatoDocumento>("SOAP");
  const [agendamentoId, setAgendamentoId] = useState("");
  const [anotacoesBrutas, setAnotacoesBrutas] = useState("");
  const [criando, setCriando] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);

  const modalControlado = modalAbertoExterno !== undefined;
  const modalAberto = modalControlado ? modalAbertoExterno : modalAbertoInterno;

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
        // Opcional para o seletor de vínculo e histórico
      });

    return () => {
      ativo = false;
    };
  }, [pacienteId]);

  function resetarFormulario() {
    setFormato("SOAP");
    setAgendamentoId("");
    setAnotacoesBrutas("");
    setErroForm(null);
  }

  function abrirModalNova() {
    resetarFormulario();
    if (modalControlado) {
      onAbrirModalExterno?.();
    } else {
      setModalAbertoInterno(true);
    }
  }

  function fecharModalNova() {
    resetarFormulario();
    if (modalControlado) {
      onFecharModalExterno?.();
    } else {
      setModalAbertoInterno(false);
    }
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
      fecharModalNova();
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
    <div className="space-y-6">
      {/* Histórico de evoluções */}
      <section className="overflow-hidden rounded-lg border border-[#E5E5E0] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#E5E5E0] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#18181B]">
              Evoluções clínicas
            </h2>
            <p className="mt-0.5 text-xs text-[#71717A]">
              Histórico cronológico de sessões, rascunhos, documentos assinados
              e retificações.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!loading && !erro && (
              <span className="text-xs tabular-nums text-[#71717A]">
                {evolucoes.length}{" "}
                {evolucoes.length === 1 ? "registro" : "registros"}
              </span>
            )}

            <select
              aria-label="Filtrar evoluções por status"
              className="h-8 rounded-md border border-[#E5E5E0] bg-white px-2.5 text-xs text-[#18181B] outline-none focus-visible:border-[#1E3A34] focus-visible:ring-2 focus-visible:ring-[#1E3A34]/20"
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

            {!modalControlado && (
              <Button
                type="button"
                size="sm"
                onClick={abrirModalNova}
                className="h-8 rounded-md bg-[#1E3A34] px-3 text-xs font-medium text-white hover:bg-[#162B26]"
              >
                <Plus className="size-3.5" />
                Nova evolução
              </Button>
            )}
          </div>
        </div>

        {erro && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E5E0] bg-[#FEF3F2] px-5 py-3 text-sm text-[#B42318]"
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
          <div className="divide-y divide-[#E5E5E0]" aria-busy="true">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 items-center gap-4 px-5 py-3.5"
              >
                <div className="col-span-3">
                  <div className="h-3.5 w-28 animate-pulse rounded bg-[#F2F2EE]" />
                </div>
                <div className="col-span-2">
                  <div className="h-5 w-20 animate-pulse rounded-full bg-[#F2F2EE]" />
                </div>
                <div className="col-span-5">
                  <div className="h-3.5 w-full animate-pulse rounded bg-[#F7F7F5]" />
                </div>
                <div className="col-span-2 flex justify-end">
                  <div className="h-3.5 w-14 animate-pulse rounded bg-[#F2F2EE]" />
                </div>
              </div>
            ))}
          </div>
        ) : evolucoes.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-[#18181B]">
              Nenhuma evolução clínica registrada
              {filtroStatus ? ` com status "${filtroStatus}"` : ""}.
            </p>
            <p className="mt-1 text-xs text-[#71717A]">
              Registre as anotações de uma sessão para gerar o rascunho clínico
              e assinar o documento.
            </p>
            {!filtroStatus && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4 rounded-md border-[#E5E5E0] bg-white text-[#18181B] hover:bg-[#FAFAF8]"
                onClick={abrirModalNova}
              >
                <Plus className="size-3.5" />
                Nova evolução
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E5E0] bg-[#FAFAF8] text-xs font-medium text-[#71717A]">
                  <th className="px-5 py-2.5 font-medium">Data</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Formato</th>
                  <th className="px-4 py-2.5 font-medium">Resumo</th>
                  <th className="px-5 py-2.5 text-right font-medium">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E0]">
                {evolucoes.map((ev) => {
                  const previa =
                    ev.texto_final ||
                    ev.rascunho_ia ||
                    ev.anotacoes_brutas ||
                    "Sem conteúdo registrado.";

                  return (
                    <tr
                      key={ev.id}
                      className="transition-colors hover:bg-[#FAFAF8]"
                    >
                      <td className="px-5 py-3 whitespace-nowrap text-xs tabular-nums text-[#52525B]">
                        {formatarDataHora(ev.created_at)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[ev.status_documento]}`}
                          >
                            {ev.status_documento === "Processando" && (
                              <Loader2 className="size-3 animate-spin" />
                            )}
                            {ev.status_documento}
                          </span>
                          {ev.evolucao_retificada_id && (
                            <span className="inline-flex items-center rounded-full bg-[#F2F2EE] px-2 py-0.5 text-[11px] font-medium text-[#52525B]">
                              Retificação
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center rounded bg-[#F2F2EE] px-2 py-0.5 text-[11px] font-medium text-[#52525B]">
                          {ev.formato_documento}
                        </span>
                      </td>
                      <td className="max-w-md px-4 py-3">
                        <p className="truncate text-xs text-[#52525B]">
                          {previa}
                        </p>
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <Link
                          href={`/evolucoes/${ev.id}`}
                          className="text-xs font-medium text-[#1E3A34] underline-offset-4 hover:underline"
                        >
                          {ev.status_documento === "Rascunho"
                            ? "Revisar"
                            : "Abrir"}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Histórico de agendamentos do paciente */}
      <section className="overflow-hidden rounded-lg border border-[#E5E5E0] bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-[#E5E5E0] px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-[#18181B]">
              Agendamentos
            </h2>
            <p className="mt-0.5 text-xs text-[#71717A]">
              Sessões registradas na agenda para este paciente.
            </p>
          </div>
          <Link
            href="/agendamentos"
            className="text-xs font-medium text-[#1E3A34] underline-offset-4 hover:underline"
          >
            Ver agenda completa
          </Link>
        </div>

        {agendamentos.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-[#71717A]">
            Nenhum agendamento registrado para este paciente.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E5E0] bg-[#FAFAF8] text-xs font-medium text-[#71717A]">
                  <th className="px-5 py-2.5 font-medium">Data e horário</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-5 py-2.5 font-medium">Observações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E0]">
                {agendamentos.map((ag) => (
                  <tr
                    key={ag.id}
                    className="transition-colors hover:bg-[#FAFAF8]"
                  >
                    <td className="px-5 py-3 whitespace-nowrap text-xs tabular-nums text-[#18181B]">
                      {formatarDataHora(ag.data_hora_inicio)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${AGENDAMENTO_STATUS_CLASSES[ag.status]}`}
                      >
                        {AGENDAMENTO_STATUS_LABEL[ag.status]}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs text-[#52525B]">
                      {ag.observacoes || (
                        <span className="text-[#71717A]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal Nova Evolução */}
      {modalAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/30 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-nova-evolucao"
        >
          <div className="w-full max-w-xl rounded-lg border border-[#E5E5E0] bg-white">
            <div className="flex items-start justify-between gap-4 border-b border-[#E5E5E0] px-5 py-4">
              <div>
                <h2
                  id="titulo-nova-evolucao"
                  className="font-serif text-lg font-semibold text-[#18181B]"
                >
                  Nova evolução clínica
                </h2>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  As anotações são armazenadas com criptografia e o rascunho é
                  estruturado em segundo plano para revisão.
                </p>
              </div>
              <button
                type="button"
                onClick={fecharModalNova}
                className="rounded-md p-1 text-[#71717A] transition-colors hover:bg-[#F7F7F5] hover:text-[#18181B]"
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleCriarEvolucao} className="space-y-4 p-5">
              {erroForm && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-[#B42318]/25 bg-[#FEF3F2] px-3 py-2 text-sm text-[#B42318]"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{erroForm}</span>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="formato-evolucao"
                    className="text-xs font-medium text-[#52525B]"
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
                    className="text-xs font-medium text-[#52525B]"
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
                        {formatarDataHora(ag.data_hora_inicio)} (
                        {AGENDAMENTO_STATUS_LABEL[ag.status]})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="anotacoes-brutas"
                  className="text-xs font-medium text-[#52525B]"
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
                  className="rounded-md border-[#E5E5E0] bg-white leading-relaxed focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E5E5E0] pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={fecharModalNova}
                  disabled={criando}
                  className="rounded-md border-[#E5E5E0] bg-white text-[#52525B] hover:bg-[#FAFAF8] hover:text-[#18181B]"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={criando}
                  className="rounded-md bg-[#1E3A34] text-white hover:bg-[#162B26]"
                >
                  {criando ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Enviando...
                    </>
                  ) : (
                    "Gerar rascunho"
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
