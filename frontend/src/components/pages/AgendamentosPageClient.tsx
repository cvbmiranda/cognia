"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CalendarPlus,
  Loader2,
  Plus,
  RotateCcw,
  X,
} from "lucide-react";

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
  Agendado: "bg-[var(--info-bg)] text-[var(--info)]",
  Concluido: "bg-[var(--success-bg)] text-[var(--success)]",
  Cancelado: "bg-[var(--neutral-bg)] text-[var(--neutral-badge)]",
  Falta: "bg-[var(--danger-bg)] text-[var(--danger)]",
};

const STATUS_DOT_CLASSES: Record<StatusAgendamento, string> = {
  Agendado: "bg-[var(--info)]",
  Concluido: "bg-[var(--success)]",
  Cancelado: "bg-[var(--neutral-badge)]",
  Falta: "bg-[var(--danger)]",
};

function toDateTimeLocalValue(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function obterChaveDia(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}`;
}

function formatarCabecalhoDia(iso: string): string {
  const texto = new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(iso));
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function formatarHora(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

const selectClasses =
  "flex h-9 w-full rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1 text-sm text-[var(--text-1)] outline-none focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-50";

const inputClasses =
  "rounded-[10px] border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] focus-visible:ring-0";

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

  const gruposPorDia = useMemo(() => {
    const grupos: {
      chave: string;
      rotulo: string;
      itens: Agendamento[];
    }[] = [];
    const indice = new Map<string, number>();

    for (const ag of agendamentos) {
      const chave = obterChaveDia(ag.data_hora_inicio);
      const pos = indice.get(chave);
      if (pos === undefined) {
        indice.set(chave, grupos.length);
        grupos.push({
          chave,
          rotulo: formatarCabecalhoDia(ag.data_hora_inicio),
          itens: [ag],
        });
      } else {
        grupos[pos].itens.push(ag);
      }
    }
    return grupos;
  }, [agendamentos]);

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
    <div className="mx-auto max-w-[1400px] space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[30px] leading-tight font-semibold tracking-[-0.02em] text-[var(--text-1)]">
            Agenda
          </h1>
          <p className="mt-1 text-sm text-[var(--text-2)]">
            Sessões agendadas, horários e acompanhamento de status.
          </p>
        </div>

        <Button
          type="button"
          onClick={abrirModalNovo}
          className="h-9 rounded-[10px] px-4"
        >
          <Plus className="size-4" strokeWidth={2} />
          Novo agendamento
        </Button>
      </div>

      {/* Barra compacta de filtros */}
      <div className="grid items-end gap-3 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1.2fr_1fr_1fr_auto]">
        <div className="space-y-1">
          <label
            htmlFor="filtro-status"
            className="block text-xs font-medium text-[var(--text-3)]"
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
            className="block text-xs font-medium text-[var(--text-3)]"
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
            className="block text-xs font-medium text-[var(--text-3)]"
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
            className={`h-9 text-xs tabular-nums ${inputClasses}`}
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="filtro-fim"
            className="block text-xs font-medium text-[var(--text-3)]"
          >
            Até
          </label>
          <Input
            id="filtro-fim"
            type="date"
            value={filtroDataFim}
            onChange={(e) => {
              setLoading(true);
              setFiltroDataFim(e.target.value);
            }}
            className={`h-9 text-xs tabular-nums ${inputClasses}`}
          />
        </div>

        {temFiltrosAtivos && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={limparFiltros}
            title="Limpar filtros"
            className="h-9 rounded-[10px] px-3 text-xs"
          >
            <RotateCcw className="size-3.5" strokeWidth={1.75} />
            Limpar
          </Button>
        )}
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
            onClick={recarregarAgendamentos}
          >
            Tentar novamente
          </Button>
        </div>
      )}

      {/* Timeline de agendamentos */}
      {loading ? (
        <div
          className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)]"
          aria-busy="true"
        >
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
            >
              <div className="flex items-center gap-4">
                <div className="h-4 w-24 animate-pulse rounded bg-[var(--surface-2)]" />
                <div className="size-2.5 rounded-full bg-[var(--surface-2)]" />
                <div className="space-y-1.5">
                  <div className="h-4 w-40 animate-pulse rounded bg-[var(--surface-2)]" />
                  <div className="h-3 w-52 animate-pulse rounded bg-[var(--surface-2)]" />
                </div>
              </div>
              <div className="h-8 w-28 animate-pulse rounded-[10px] bg-[var(--surface-2)]" />
            </div>
          ))}
        </div>
      ) : agendamentos.length === 0 ? (
        <div className="flex flex-col items-center rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-6 py-12 text-center">
          <div className="flex size-11 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--primary)]">
            <CalendarPlus className="size-5" strokeWidth={1.5} />
          </div>
          <h2 className="mt-3.5 font-display text-base font-semibold text-[var(--text-1)]">
            Nenhum agendamento encontrado
          </h2>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--text-3)]">
            {temFiltrosAtivos
              ? "Ajuste ou limpe os filtros selecionados para visualizar outros horários."
              : "Agende a primeira sessão para organizar seus atendimentos da semana."}
          </p>
          <div className="mt-5 flex items-center gap-2">
            {temFiltrosAtivos ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="rounded-[10px]"
                onClick={limparFiltros}
              >
                <RotateCcw className="size-3.5" />
                Limpar filtros
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                className="rounded-[10px]"
                onClick={abrirModalNovo}
              >
                <Plus className="size-4" />
                Novo agendamento
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {gruposPorDia.map((grupo) => (
            <section
              key={grupo.chave}
              className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]"
            >
              <header className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-2)]/60 px-5 py-2.5">
                <h2 className="font-display text-xs font-semibold tabular-nums text-[var(--text-2)]">
                  {grupo.rotulo}
                </h2>
                <span className="text-xs tabular-nums text-[var(--text-3)]">
                  {grupo.itens.length}{" "}
                  {grupo.itens.length === 1 ? "sessão" : "sessões"}
                </span>
              </header>

              <ol className="divide-y divide-[var(--border)]">
                {grupo.itens.map((ag) => {
                  const paciente = pacientesPorId.get(ag.paciente_id);
                  const nomePaciente = paciente?.nome_completo ?? "Paciente";

                  return (
                    <li
                      key={ag.id}
                      className="flex flex-col gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--surface-2)] sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-4 sm:items-center">
                        {/* Horário em destaque */}
                        <div className="w-24 shrink-0 tabular-nums">
                          <p className="text-sm font-semibold text-[var(--text-1)]">
                            {formatarHora(ag.data_hora_inicio)}
                          </p>
                          <p className="text-xs text-[var(--text-3)]">
                            até {formatarHora(ag.data_hora_fim)}
                          </p>
                        </div>

                        {/* Indicador vertical / ponto de status */}
                        <div
                          className="mt-1.5 flex shrink-0 flex-col items-center sm:mt-0"
                          aria-hidden="true"
                        >
                          <span
                            className={`h-8 w-1 rounded-full ${STATUS_DOT_CLASSES[ag.status]}`}
                          />
                        </div>

                        {/* Paciente, badge e observação */}
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/pacientes/${ag.paciente_id}`}
                              className="truncate text-sm font-semibold text-[var(--text-1)] transition-colors hover:text-[var(--primary)]"
                            >
                              {nomePaciente}
                            </Link>
                            <span
                              className={`inline-flex items-center rounded-[7px] px-2 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[ag.status]}`}
                            >
                              {STATUS_LABELS[ag.status]}
                            </span>
                          </div>
                          {ag.observacoes && (
                            <p className="max-w-xl truncate text-xs text-[var(--text-2)]">
                              {ag.observacoes}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Ações à direita */}
                      <div className="flex shrink-0 items-center justify-end gap-2 sm:pl-4">
                        <select
                          aria-label={`Alterar status do agendamento de ${nomePaciente}`}
                          className="h-8 rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text-1)] outline-none focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] disabled:opacity-50"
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

                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => abrirModalEditar(ag)}
                          className="h-8 rounded-[10px] px-3 text-xs"
                        >
                          Editar
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}

      {/* Modal Novo Agendamento */}
      {modalNovoAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-novo-agendamento"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
              <div>
                <h2
                  id="titulo-novo-agendamento"
                  className="font-display text-lg font-semibold text-[var(--text-1)]"
                >
                  Novo agendamento
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-3)]">
                  Defina o paciente e o intervalo de horário da sessão.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalNovoAberto(false)}
                className="rounded-md p-1 text-[var(--text-3)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-1)]"
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleCriarAgendamento} className="space-y-4 p-5">
              {erroNovo && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{erroNovo}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="novo-paciente"
                  className="text-xs font-medium text-[var(--text-2)]"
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
                    className="text-xs font-medium text-[var(--text-2)]"
                  >
                    Início *
                  </label>
                  <Input
                    id="novo-inicio"
                    type="datetime-local"
                    value={novoInicio}
                    onChange={(e) => setNovoInicio(e.target.value)}
                    disabled={salvandoNovo}
                    className={`h-9 tabular-nums ${inputClasses}`}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="novo-fim"
                    className="text-xs font-medium text-[var(--text-2)]"
                  >
                    Término *
                  </label>
                  <Input
                    id="novo-fim"
                    type="datetime-local"
                    value={novoFim}
                    onChange={(e) => setNovoFim(e.target.value)}
                    disabled={salvandoNovo}
                    className={`h-9 tabular-nums ${inputClasses}`}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="novo-obs"
                  className="text-xs font-medium text-[var(--text-2)]"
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
                  className={inputClasses}
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setModalNovoAberto(false)}
                  disabled={salvandoNovo}
                  className="rounded-[10px]"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={salvandoNovo}
                  className="rounded-[10px]"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-editar-agendamento"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
              <div>
                <h2
                  id="titulo-editar-agendamento"
                  className="font-display text-lg font-semibold text-[var(--text-1)]"
                >
                  Editar agendamento
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-3)]">
                  {pacientesPorId.get(editando.paciente_id)?.nome_completo ??
                    "Paciente"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditando(null)}
                className="rounded-md p-1 text-[var(--text-3)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-1)]"
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSalvarEdicao} className="space-y-4 p-5">
              {erroEdit && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{erroEdit}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-status"
                  className="text-xs font-medium text-[var(--text-2)]"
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
                    className="text-xs font-medium text-[var(--text-2)]"
                  >
                    Início
                  </label>
                  <Input
                    id="edit-inicio"
                    type="datetime-local"
                    value={editInicio}
                    onChange={(e) => setEditInicio(e.target.value)}
                    disabled={salvandoEdit}
                    className={`h-9 tabular-nums ${inputClasses}`}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-fim"
                    className="text-xs font-medium text-[var(--text-2)]"
                  >
                    Término
                  </label>
                  <Input
                    id="edit-fim"
                    type="datetime-local"
                    value={editFim}
                    onChange={(e) => setEditFim(e.target.value)}
                    disabled={salvandoEdit}
                    className={`h-9 tabular-nums ${inputClasses}`}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-obs"
                  className="text-xs font-medium text-[var(--text-2)]"
                >
                  Observações
                </label>
                <Textarea
                  id="edit-obs"
                  rows={3}
                  value={editObs}
                  onChange={(e) => setEditObs(e.target.value)}
                  disabled={salvandoEdit}
                  className={inputClasses}
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setEditando(null)}
                  disabled={salvandoEdit}
                  className="rounded-[10px]"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={salvandoEdit}
                  className="rounded-[10px]"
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
