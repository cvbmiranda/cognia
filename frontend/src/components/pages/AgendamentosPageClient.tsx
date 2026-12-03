"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Calendar,
  Clock,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  User,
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
  Agendado:
    "bg-sky-500/10 text-sky-700 dark:text-sky-400",
  Concluido:
    "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  Cancelado:
    "bg-muted text-muted-foreground",
  Falta:
    "bg-amber-500/10 text-amber-700 dark:text-amber-400",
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
    weekday: "short",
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
  "flex h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

export default function AgendamentosPage() {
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
  }, [filtroPacienteId, filtroStatus, filtroDataInicio, filtroDataFim, reloadKey]);

  function recarregarAgendamentos() {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }

  const temFiltrosAtivos = Boolean(
    filtroStatus || filtroPacienteId || filtroDataInicio || filtroDataFim
  );

  function limparFiltros() {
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
      setErroNovo("Selecione o paciente e informe os horários de início e fim.");
      return;
    }

    const inicioDate = new Date(novoInicio);
    const fimDate = new Date(novoFim);
    if (fimDate <= inicioDate) {
      setErroNovo("O horário de término deve ser posterior ao horário de início.");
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
      setErroEdit("O horário de término deve ser posterior ao horário de início.");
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
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Agenda</h1>
          <p className="text-sm text-muted-foreground">
            Gerencie atendimentos, horários e status das sessões.
          </p>
        </div>

        <Button type="button" size="lg" onClick={abrirModalNovo}>
          <Plus className="size-4" />
          Novo Agendamento
        </Button>
      </div>

      {/* Barra de filtros */}
      <Card>
        <CardContent className="grid gap-3 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <label htmlFor="filtro-status" className="text-xs font-medium text-muted-foreground">
              Status
            </label>
            <select
              id="filtro-status"
              className={selectClasses}
              value={filtroStatus}
              onChange={(e) =>
                setFiltroStatus(e.target.value as StatusAgendamento | "")
              }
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
            <label htmlFor="filtro-paciente" className="text-xs font-medium text-muted-foreground">
              Paciente
            </label>
            <select
              id="filtro-paciente"
              className={selectClasses}
              value={filtroPacienteId}
              onChange={(e) => setFiltroPacienteId(e.target.value)}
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
            <label htmlFor="filtro-inicio" className="text-xs font-medium text-muted-foreground">
              De
            </label>
            <Input
              id="filtro-inicio"
              type="date"
              value={filtroDataInicio}
              onChange={(e) => setFiltroDataInicio(e.target.value)}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="filtro-fim" className="text-xs font-medium text-muted-foreground">
              Até
            </label>
            <div className="flex gap-2">
              <Input
                id="filtro-fim"
                type="date"
                value={filtroDataFim}
                onChange={(e) => setFiltroDataFim(e.target.value)}
              />
              {temFiltrosAtivos && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={limparFiltros}
                  title="Limpar filtros"
                  aria-label="Limpar filtros"
                >
                  <RotateCcw className="size-4" />
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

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
            onClick={recarregarAgendamentos}
          >
            Tentar novamente
          </Button>
        </div>
      )}

      {/* Lista cronológica */}
      {loading ? (
        <div className="flex items-center justify-center rounded-xl border bg-card py-16 text-sm text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin" />
          Carregando agendamentos...
        </div>
      ) : agendamentos.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Calendar className="size-5" />
            </div>
            <h2 className="text-base font-medium">
              Nenhum agendamento encontrado
            </h2>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              {temFiltrosAtivos
                ? "Tente ajustar ou limpar os filtros para visualizar outros horários."
                : "Agende a primeira sessão clínica para começar a organizar sua semana."}
            </p>
            {!temFiltrosAtivos && (
              <Button
                type="button"
                variant="outline"
                className="mt-4"
                onClick={abrirModalNovo}
              >
                <Plus className="size-4" />
                Novo Agendamento
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {agendamentos.map((ag) => {
            const paciente = pacientesPorId.get(ag.paciente_id);
            const nomePaciente = paciente?.nome_completo ?? "Paciente";

            return (
              <Card key={ag.id}>
                <CardContent className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/pacientes/${ag.paciente_id}`}
                        className="inline-flex items-center gap-1.5 text-base font-medium hover:underline"
                      >
                        <User className="size-4 text-muted-foreground" />
                        <span>{nomePaciente}</span>
                      </Link>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[ag.status]}`}
                      >
                        {STATUS_LABELS[ag.status]}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="size-3.5" />
                        {formatarDia(ag.data_hora_inicio)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="size-3.5" />
                        {formatarHora(ag.data_hora_inicio)} —{" "}
                        {formatarHora(ag.data_hora_fim)}
                      </span>
                    </div>

                    {ag.observacoes && (
                      <p className="text-sm text-muted-foreground">
                        {ag.observacoes}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <select
                      aria-label={`Alterar status do agendamento de ${nomePaciente}`}
                      className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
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
                      variant="outline"
                      size="sm"
                      onClick={() => abrirModalEditar(ag)}
                    >
                      <Pencil className="size-3.5" />
                      Editar
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal Novo Agendamento */}
      {modalNovoAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-novo-agendamento"
        >
          <Card className="w-full max-w-lg shadow-lg">
            <CardHeader className="flex flex-row items-start justify-between gap-4 border-b pb-4">
              <div>
                <CardTitle id="titulo-novo-agendamento" className="text-lg">
                  Novo Agendamento
                </CardTitle>
                <CardDescription>
                  Defina o paciente e o intervalo de horário da sessão.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setModalNovoAberto(false)}
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </Button>
            </CardHeader>

            <form onSubmit={handleCriarAgendamento}>
              <CardContent className="space-y-4 pt-4">
                {erroNovo && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <span>{erroNovo}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="novo-paciente"
                    className="text-sm font-medium"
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
                      className="text-sm font-medium"
                    >
                      Início *
                    </label>
                    <Input
                      id="novo-inicio"
                      type="datetime-local"
                      value={novoInicio}
                      onChange={(e) => setNovoInicio(e.target.value)}
                      disabled={salvandoNovo}
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="novo-fim" className="text-sm font-medium">
                      Término *
                    </label>
                    <Input
                      id="novo-fim"
                      type="datetime-local"
                      value={novoFim}
                      onChange={(e) => setNovoFim(e.target.value)}
                      disabled={salvandoNovo}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="novo-obs" className="text-sm font-medium">
                    Observações
                  </label>
                  <Textarea
                    id="novo-obs"
                    rows={3}
                    placeholder="Notas breves sobre o atendimento (salvas criptografadas)..."
                    value={novoObs}
                    onChange={(e) => setNovoObs(e.target.value)}
                    disabled={salvandoNovo}
                  />
                </div>

                <div className="flex justify-end gap-2 border-t pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setModalNovoAberto(false)}
                    disabled={salvandoNovo}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={salvandoNovo}>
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
              </CardContent>
            </form>
          </Card>
        </div>
      )}

      {/* Modal Editar Agendamento */}
      {editando && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-editar-agendamento"
        >
          <Card className="w-full max-w-lg shadow-lg">
            <CardHeader className="flex flex-row items-start justify-between gap-4 border-b pb-4">
              <div>
                <CardTitle id="titulo-editar-agendamento" className="text-lg">
                  Editar Agendamento
                </CardTitle>
                <CardDescription>
                  {pacientesPorId.get(editando.paciente_id)?.nome_completo ??
                    "Paciente"}
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setEditando(null)}
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </Button>
            </CardHeader>

            <form onSubmit={handleSalvarEdicao}>
              <CardContent className="space-y-4 pt-4">
                {erroEdit && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <span>{erroEdit}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="edit-status" className="text-sm font-medium">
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
                      className="text-sm font-medium"
                    >
                      Início
                    </label>
                    <Input
                      id="edit-inicio"
                      type="datetime-local"
                      value={editInicio}
                      onChange={(e) => setEditInicio(e.target.value)}
                      disabled={salvandoEdit}
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="edit-fim" className="text-sm font-medium">
                      Término
                    </label>
                    <Input
                      id="edit-fim"
                      type="datetime-local"
                      value={editFim}
                      onChange={(e) => setEditFim(e.target.value)}
                      disabled={salvandoEdit}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="edit-obs" className="text-sm font-medium">
                    Observações
                  </label>
                  <Textarea
                    id="edit-obs"
                    rows={3}
                    value={editObs}
                    onChange={(e) => setEditObs(e.target.value)}
                    disabled={salvandoEdit}
                  />
                </div>

                <div className="flex justify-end gap-2 border-t pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditando(null)}
                    disabled={salvandoEdit}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={salvandoEdit}>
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
              </CardContent>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
