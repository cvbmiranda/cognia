"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, Loader2, Plus, RotateCcw, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { agendamentosService } from "@/services/agendamentos";
import { pacientesService } from "@/services/pacientes";
import type {
  Agendamento,
  AgendamentoUpdate,
  Paciente,
  StatusAgendamento,
} from "@/types/api";

const STATUS_OPCOES: StatusAgendamento[] = [
  "Agendado",
  "Concluido",
  "Cancelado",
  "Falta",
];

const STATUS_LABELS: Record<StatusAgendamento, string> = {
  Agendado: "Agendado",
  Concluido: "Concluído",
  Cancelado: "Cancelado",
  Falta: "Falta",
};

const STATUS_BADGE_CLASSES: Record<StatusAgendamento, string> = {
  Agendado: "bg-[#EEF4F7] text-[#24546B]",
  Concluido: "bg-[#F0F2F0] text-[#1E3A34]",
  Cancelado: "bg-[#F2F2EE] text-[#71717A]",
  Falta: "bg-[#FEF7EC] text-[#9A5B13]",
};

function toDateTimeLocalValue(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatarDia(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(iso));
}

function formatarHora(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

const selectClasses =
  "flex h-9 w-full rounded-md border border-[#E5E5E0] bg-white px-3 py-1 text-sm text-[#18181B] outline-none focus-visible:border-[#1E3A34] focus-visible:ring-3 focus-visible:ring-[#1E3A34]/20 disabled:cursor-not-allowed disabled:opacity-50";

export default function AgendamentosPageClient() {
  const [agendamentos, setAgendamentos] = useState<Agendamento[]>([]);
  const [pacientes, setPacientes] = useState<Paciente[]>([]);

  // Filtros
  const [filtroStatus, setFiltroStatus] = useState<StatusAgendamento | "">("");
  const [filtroPacienteId, setFiltroPacienteId] = useState("");
  const [filtroDataInicio, setFiltroDataInicio] = useState("");
  const [filtroDataFim, setFiltroDataFim] = useState("");

  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [atualizandoStatusId, setAtualizandoStatusId] = useState<string | null>(
    null
  );

  // Modal Novo Agendamento
  const [modalNovoAberto, setModalNovoAberto] = useState(false);
  const [novoPacienteId, setNovoPacienteId] = useState("");
  const [novoInicio, setNovoInicio] = useState("");
  const [novoFim, setNovoFim] = useState("");
  const [novoObs, setNovoObs] = useState("");
  const [salvandoNovo, setSalvandoNovo] = useState(false);
  const [erroNovo, setErroNovo] = useState<string | null>(null);

  // Modal Editar Agendamento
  const [editando, setEditando] = useState<Agendamento | null>(null);
  const [editInicio, setEditInicio] = useState("");
  const [editFim, setEditFim] = useState("");
  const [editStatus, setEditStatus] = useState<StatusAgendamento>("Agendado");
  const [editObs, setEditObs] = useState("");
  const [salvandoEdit, setSalvandoEdit] = useState(false);
  const [erroEdit, setErroEdit] = useState<string | null>(null);

  const pacientesPorId = useMemo(() => {
    const map = new Map<string, Paciente>();
    for (const p of pacientes) {
      map.set(p.id, p);
    }
    return map;
  }, [pacientes]);

  const pacientesAtivos = useMemo(
    () => pacientes.filter((p) => p.ativo),
    [pacientes]
  );

  useEffect(() => {
    let ativo = true;
    pacientesService
      .listarPacientes({ apenas_ativos: false, limit: 100 })
      .then((lista) => {
        if (ativo) setPacientes(lista);
      })
      .catch(() => {
        // Erro de pacientes será refletido na tela principal caso a API esteja indisponível
      });

    return () => {
      ativo = false;
    };
  }, []);

  useEffect(() => {
    let ativo = true;
    agendamentosService
      .listarAgendamentos({
        paciente_id: filtroPacienteId || undefined,
        status: filtroStatus || undefined,
        data_inicio: filtroDataInicio
          ? new Date(`${filtroDataInicio}T00:00:00`).toISOString()
          : undefined,
        data_fim: filtroDataFim
          ? new Date(`${filtroDataFim}T23:59:59`).toISOString()
          : undefined,
        limit: 100,
      })
      .then((lista) => {
        if (!ativo) return;
        setAgendamentos(lista);
        setErro(null);
      })
      .catch((error) => {
        if (!ativo) return;
        if (error instanceof ApiError) {
          setErro(error.detail);
        } else {
          setErro("Não foi possível carregar a agenda. Tente novamente.");
        }
      })
      .finally(() => {
        if (ativo) setLoading(false);
      });

    return () => {
      ativo = false;
    };
  }, [
    filtroPacienteId,
    filtroStatus,
    filtroDataInicio,
    filtroDataFim,
    reloadKey,
  ]);

  function recarregarAgendamentos() {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }

  const temFiltrosAtivos = Boolean(
    filtroStatus || filtroPacienteId || filtroDataInicio || filtroDataFim
  );

  function limparFiltros() {
    setLoading(true);
    setFiltroStatus("");
    setFiltroPacienteId("");
    setFiltroDataInicio("");
    setFiltroDataFim("");
  }

  function abrirModalNovo() {
    setNovoPacienteId(pacientesAtivos[0]?.id ?? "");
    setNovoInicio("");
    setNovoFim("");
    setNovoObs("");
    setErroNovo(null);
    setModalNovoAberto(true);
  }

  async function handleCriarAgendamento(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErroNovo(null);

    if (!novoPacienteId || !novoInicio || !novoFim) {
      setErroNovo(
        "Selecione o paciente e informe os horários de início e fim."
      );
      return;
    }

    const inicioDate = new Date(novoInicio);
    const fimDate = new Date(novoFim);
    if (fimDate <= inicioDate) {
      setErroNovo(
        "O horário de término deve ser posterior ao horário de início."
      );
      return;
    }

    setSalvandoNovo(true);
    try {
      await agendamentosService.criarAgendamento({
        paciente_id: novoPacienteId,
        data_hora_inicio: inicioDate.toISOString(),
        data_hora_fim: fimDate.toISOString(),
        observacoes: novoObs.trim() || null,
      });
      setModalNovoAberto(false);
      recarregarAgendamentos();
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 409) {
          setErroNovo(
            "Conflito de horário: já existe outro agendamento neste intervalo."
          );
        } else {
          setErroNovo(error.detail);
        }
      } else {
        setErroNovo("Não foi possível criar o agendamento.");
      }
    } finally {
      setSalvandoNovo(false);
    }
  }

  function abrirModalEditar(ag: Agendamento) {
    setEditando(ag);
    setEditInicio(toDateTimeLocalValue(ag.data_hora_inicio));
    setEditFim(toDateTimeLocalValue(ag.data_hora_fim));
    setEditStatus(ag.status);
    setEditObs(ag.observacoes ?? "");
    setErroEdit(null);
  }

  async function handleSalvarEdicao(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editando) return;
    setErroEdit(null);

    const inicioDate = new Date(editInicio);
    const fimDate = new Date(editFim);
    if (fimDate <= inicioDate) {
      setErroEdit(
        "O horário de término deve ser posterior ao horário de início."
      );
      return;
    }

    const payload: AgendamentoUpdate = {};
    const novoInicioIso = inicioDate.toISOString();
    const novoFimIso = fimDate.toISOString();
    const novaObs = editObs.trim() || null;

    if (
      Math.abs(
        new Date(editando.data_hora_inicio).getTime() - inicioDate.getTime()
      ) >= 60_000
    ) {
      payload.data_hora_inicio = novoInicioIso;
    }
    if (
      Math.abs(new Date(editando.data_hora_fim).getTime() - fimDate.getTime()) >=
      60_000
    ) {
      payload.data_hora_fim = novoFimIso;
    }
    if (editStatus !== editando.status) {
      payload.status = editStatus;
    }
    if (novaObs !== (editando.observacoes ?? null)) {
      payload.observacoes = novaObs;
    }

    if (Object.keys(payload).length === 0) {
      setEditando(null);
      return;
    }

    setSalvandoEdit(true);
    try {
      await agendamentosService.atualizarAgendamento(editando.id, payload);
      setEditando(null);
      recarregarAgendamentos();
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 409) {
          setErroEdit(
            "Conflito de horário: já existe outro agendamento neste intervalo."
          );
        } else {
          setErroEdit(error.detail);
        }
      } else {
        setErroEdit("Não foi possível atualizar o agendamento.");
      }
    } finally {
      setSalvandoEdit(false);
    }
  }

  async function handleAlterarStatusRapido(
    ag: Agendamento,
    novoStatus: StatusAgendamento
  ) {
    if (novoStatus === ag.status) return;
    setAtualizandoStatusId(ag.id);
    setErro(null);
    try {
      const atualizado = await agendamentosService.atualizarAgendamento(ag.id, {
        status: novoStatus,
      });
      setAgendamentos((prev) =>
        prev.map((item) => (item.id === atualizado.id ? atualizado : item))
      );
    } catch (error) {
      if (error instanceof ApiError) {
        setErro(error.detail);
      } else {
        setErro("Não foi possível alterar o status do agendamento.");
      }
    } finally {
      setAtualizandoStatusId(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#18181B]">
            Agenda
          </h1>
          <p className="mt-1 text-sm text-[#52525B]">
            Sessões agendadas, horários e acompanhamento de status.
          </p>
        </div>

        <Button
          type="button"
          onClick={abrirModalNovo}
          className="h-9 rounded-md bg-[#1E3A34] px-3.5 text-sm font-medium text-white hover:bg-[#162B26]"
        >
          <Plus className="size-4" />
          Novo agendamento
        </Button>
      </div>

      {/* Barra de filtros compacta */}
      <div className="grid gap-3 rounded-lg border border-[#E5E5E0] bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <label
            htmlFor="filtro-status"
            className="block text-xs font-medium text-[#71717A]"
          >
            Status
          </label>
          <select
            id="filtro-status"
            className={selectClasses}
            value={filtroStatus}
            onChange={(e) => {
              setLoading(true);
              setFiltroStatus(e.target.value as StatusAgendamento | "");
            }}
          >
            <option value="">Todos os status</option>
            {STATUS_OPCOES.map((st) => (
              <option key={st} value={st}>
                {STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="filtro-paciente"
            className="block text-xs font-medium text-[#71717A]"
          >
            Paciente
          </label>
          <select
            id="filtro-paciente"
            className={selectClasses}
            value={filtroPacienteId}
            onChange={(e) => {
              setLoading(true);
              setFiltroPacienteId(e.target.value);
            }}
          >
            <option value="">Todos os pacientes</option>
            {pacientes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome_completo}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="filtro-inicio"
            className="block text-xs font-medium text-[#71717A]"
          >
            De
          </label>
          <Input
            id="filtro-inicio"
            type="date"
            value={filtroDataInicio}
            onChange={(e) => {
              setLoading(true);
              setFiltroDataInicio(e.target.value);
            }}
            className="h-9 rounded-md border-[#E5E5E0] bg-white text-xs tabular-nums focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="filtro-fim"
            className="block text-xs font-medium text-[#71717A]"
          >
            Até
          </label>
          <div className="flex gap-2">
            <Input
              id="filtro-fim"
              type="date"
              value={filtroDataFim}
              onChange={(e) => {
                setLoading(true);
                setFiltroDataFim(e.target.value);
              }}
              className="h-9 rounded-md border-[#E5E5E0] bg-white text-xs tabular-nums focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
            />
            {temFiltrosAtivos && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={limparFiltros}
                title="Limpar filtros"
                aria-label="Limpar filtros"
                className="h-9 w-9 shrink-0 rounded-md border-[#E5E5E0] bg-white text-[#52525B] hover:bg-[#FAFAF8] hover:text-[#18181B]"
              >
                <RotateCcw className="size-4" />
              </Button>
            )}
          </div>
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
            onClick={recarregarAgendamentos}
          >
            Tentar novamente
          </Button>
        </div>
      )}

      {/* Tabela de agendamentos */}
      <div className="overflow-hidden rounded-lg border border-[#E5E5E0] bg-white">
        {loading ? (
          <div className="divide-y divide-[#E5E5E0]" aria-busy="true">
            <div className="grid grid-cols-12 gap-4 bg-[#FAFAF8] px-4 py-2.5 text-xs font-medium text-[#71717A]">
              <div className="col-span-3">Data e horário</div>
              <div className="col-span-3">Paciente</div>
              <div className="col-span-2">Status</div>
              <div className="col-span-2">Observações</div>
              <div className="col-span-2 text-right">Ações</div>
            </div>
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 items-center gap-4 px-4 py-3.5"
              >
                <div className="col-span-3 space-y-1.5">
                  <div className="h-4 w-24 animate-pulse rounded bg-[#F2F2EE]" />
                  <div className="h-3 w-20 animate-pulse rounded bg-[#F7F7F5]" />
                </div>
                <div className="col-span-3">
                  <div className="h-4 w-32 animate-pulse rounded bg-[#F2F2EE]" />
                </div>
                <div className="col-span-2">
                  <div className="h-5 w-16 animate-pulse rounded-full bg-[#F2F2EE]" />
                </div>
                <div className="col-span-2">
                  <div className="h-3 w-28 animate-pulse rounded bg-[#F7F7F5]" />
                </div>
                <div className="col-span-2 flex justify-end">
                  <div className="h-7 w-20 animate-pulse rounded bg-[#F2F2EE]" />
                </div>
              </div>
            ))}
          </div>
        ) : agendamentos.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-[#18181B]">
              Nenhum agendamento encontrado.
            </p>
            <p className="mt-1 text-sm text-[#71717A]">
              {temFiltrosAtivos
                ? "Ajuste ou limpe os filtros para visualizar outros horários."
                : "Crie o primeiro agendamento para organizar sua semana clínica."}
            </p>
            {!temFiltrosAtivos && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4 rounded-md border-[#E5E5E0] text-[#18181B] hover:bg-[#FAFAF8]"
                onClick={abrirModalNovo}
              >
                <Plus className="size-4" />
                Novo agendamento
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E5E0] bg-[#FAFAF8] text-xs font-medium text-[#71717A]">
                  <th className="px-4 py-2.5 font-medium">Data e horário</th>
                  <th className="px-4 py-2.5 font-medium">Paciente</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="hidden px-4 py-2.5 font-medium md:table-cell">
                    Observações
                  </th>
                  <th className="px-4 py-2.5 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E0]">
                {agendamentos.map((ag) => {
                  const paciente = pacientesPorId.get(ag.paciente_id);
                  const nomePaciente = paciente?.nome_completo ?? "Paciente";

                  return (
                    <tr
                      key={ag.id}
                      className="transition-colors hover:bg-[#FAFAF8]"
                    >
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                        <p className="text-sm font-medium text-[#18181B]">
                          {formatarDia(ag.data_hora_inicio)}
                        </p>
                        <p className="text-xs text-[#71717A]">
                          {formatarHora(ag.data_hora_inicio)} –{" "}
                          {formatarHora(ag.data_hora_fim)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/pacientes/${ag.paciente_id}`}
                          className="font-medium text-[#18181B] hover:text-[#1E3A34]"
                        >
                          {nomePaciente}
                        </Link>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[ag.status]}`}
                        >
                          {STATUS_LABELS[ag.status]}
                        </span>
                      </td>
                      <td className="hidden max-w-xs truncate px-4 py-3 text-xs text-[#52525B] md:table-cell">
                        {ag.observacoes || "—"}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <select
                            aria-label={`Alterar status do agendamento de ${nomePaciente}`}
                            className="h-7 rounded-md border border-[#E5E5E0] bg-white px-2 text-xs text-[#52525B] outline-none focus-visible:border-[#1E3A34] focus-visible:ring-2 focus-visible:ring-[#1E3A34]/20 disabled:opacity-50"
                            value={ag.status}
                            disabled={atualizandoStatusId === ag.id}
                            onChange={(e) =>
                              void handleAlterarStatusRapido(
                                ag,
                                e.target.value as StatusAgendamento
                              )
                            }
                          >
                            {STATUS_OPCOES.map((st) => (
                              <option key={st} value={st}>
                                {STATUS_LABELS[st]}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => abrirModalEditar(ag)}
                            className="text-xs font-medium text-[#1E3A34] underline-offset-4 hover:underline"
                          >
                            Editar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Novo Agendamento */}
      {modalNovoAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/30 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-novo-agendamento"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#E5E5E0] bg-white">
            <div className="flex items-start justify-between gap-4 border-b border-[#E5E5E0] px-5 py-4">
              <div>
                <h2
                  id="titulo-novo-agendamento"
                  className="font-serif text-lg font-semibold text-[#18181B]"
                >
                  Novo agendamento
                </h2>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  Defina o paciente e o intervalo de horário da sessão.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalNovoAberto(false)}
                className="rounded-md p-1 text-[#71717A] transition-colors hover:bg-[#F7F7F5] hover:text-[#18181B]"
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleCriarAgendamento} className="space-y-4 p-5">
              {erroNovo && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-[#B42318]/25 bg-[#FEF3F2] px-3 py-2 text-sm text-[#B42318]"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{erroNovo}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="novo-paciente"
                  className="text-xs font-medium text-[#52525B]"
                >
                  Paciente *
                </label>
                <select
                  id="novo-paciente"
                  className={selectClasses}
                  value={novoPacienteId}
                  onChange={(e) => setNovoPacienteId(e.target.value)}
                  disabled={salvandoNovo}
                  required
                >
                  <option value="">Selecione um paciente</option>
                  {pacientesAtivos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome_completo}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="novo-inicio"
                    className="text-xs font-medium text-[#52525B]"
                  >
                    Início *
                  </label>
                  <Input
                    id="novo-inicio"
                    type="datetime-local"
                    value={novoInicio}
                    onChange={(e) => setNovoInicio(e.target.value)}
                    disabled={salvandoNovo}
                    className="rounded-md border-[#E5E5E0] bg-white tabular-nums focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="novo-fim"
                    className="text-xs font-medium text-[#52525B]"
                  >
                    Término *
                  </label>
                  <Input
                    id="novo-fim"
                    type="datetime-local"
                    value={novoFim}
                    onChange={(e) => setNovoFim(e.target.value)}
                    disabled={salvandoNovo}
                    className="rounded-md border-[#E5E5E0] bg-white tabular-nums focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="novo-obs"
                  className="text-xs font-medium text-[#52525B]"
                >
                  Observações
                </label>
                <Textarea
                  id="novo-obs"
                  rows={3}
                  placeholder="Notas breves sobre o atendimento (armazenadas com criptografia)..."
                  value={novoObs}
                  onChange={(e) => setNovoObs(e.target.value)}
                  disabled={salvandoNovo}
                  className="rounded-md border-[#E5E5E0] bg-white focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E5E5E0] pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalNovoAberto(false)}
                  disabled={salvandoNovo}
                  className="rounded-md border-[#E5E5E0] bg-white text-[#52525B] hover:bg-[#FAFAF8] hover:text-[#18181B]"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={salvandoNovo}
                  className="rounded-md bg-[#1E3A34] text-white hover:bg-[#162B26]"
                >
                  {salvandoNovo ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Agendando...
                    </>
                  ) : (
                    "Criar agendamento"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Editar Agendamento */}
      {editando && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/30 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-editar-agendamento"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#E5E5E0] bg-white">
            <div className="flex items-start justify-between gap-4 border-b border-[#E5E5E0] px-5 py-4">
              <div>
                <h2
                  id="titulo-editar-agendamento"
                  className="font-serif text-lg font-semibold text-[#18181B]"
                >
                  Editar agendamento
                </h2>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  {pacientesPorId.get(editando.paciente_id)?.nome_completo ??
                    "Paciente"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditando(null)}
                className="rounded-md p-1 text-[#71717A] transition-colors hover:bg-[#F7F7F5] hover:text-[#18181B]"
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSalvarEdicao} className="space-y-4 p-5">
              {erroEdit && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-[#B42318]/25 bg-[#FEF3F2] px-3 py-2 text-sm text-[#B42318]"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{erroEdit}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-status"
                  className="text-xs font-medium text-[#52525B]"
                >
                  Status
                </label>
                <select
                  id="edit-status"
                  className={selectClasses}
                  value={editStatus}
                  onChange={(e) =>
                    setEditStatus(e.target.value as StatusAgendamento)
                  }
                  disabled={salvandoEdit}
                >
                  {STATUS_OPCOES.map((st) => (
                    <option key={st} value={st}>
                      {STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-inicio"
                    className="text-xs font-medium text-[#52525B]"
                  >
                    Início
                  </label>
                  <Input
                    id="edit-inicio"
                    type="datetime-local"
                    value={editInicio}
                    onChange={(e) => setEditInicio(e.target.value)}
                    disabled={salvandoEdit}
                    className="rounded-md border-[#E5E5E0] bg-white tabular-nums focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-fim"
                    className="text-xs font-medium text-[#52525B]"
                  >
                    Término
                  </label>
                  <Input
                    id="edit-fim"
                    type="datetime-local"
                    value={editFim}
                    onChange={(e) => setEditFim(e.target.value)}
                    disabled={salvandoEdit}
                    className="rounded-md border-[#E5E5E0] bg-white tabular-nums focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-obs"
                  className="text-xs font-medium text-[#52525B]"
                >
                  Observações
                </label>
                <Textarea
                  id="edit-obs"
                  rows={3}
                  value={editObs}
                  onChange={(e) => setEditObs(e.target.value)}
                  disabled={salvandoEdit}
                  className="rounded-md border-[#E5E5E0] bg-white focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E5E5E0] pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditando(null)}
                  disabled={salvandoEdit}
                  className="rounded-md border-[#E5E5E0] bg-white text-[#52525B] hover:bg-[#FAFAF8] hover:text-[#18181B]"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={salvandoEdit}
                  className="rounded-md bg-[#1E3A34] text-white hover:bg-[#162B26]"
                >
                  {salvandoEdit ? (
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
          </div>
        </div>
      )}
    </div>
  );
}
