"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  FileText,
  Loader2,
  MoreHorizontal,
  Plus,
  Trash2,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { FORMATOS_OPCOES, obterRotuloFormato } from "@/lib/formatos";
import { agendamentosService } from "@/services/agendamentos";
import { evolucaoService } from "@/services/evolucao";
import type {
  Agendamento,
  Evolucao,
  FormatoDocumento,
  StatusAgendamento,
  StatusDocumento,
  StatusRotina,
} from "@/types/api";

const ROTINA_OPCOES: StatusRotina[] = ["Não informado", "Sim", "Não"];

const STATUS_FILTRO_OPCOES: { value: StatusDocumento | ""; label: string }[] = [
  { value: "", label: "Todos os status" },
  { value: "Processando", label: "Processando" },
  { value: "Rascunho", label: "Rascunho" },
  { value: "Finalizado", label: "Finalizado" },
  { value: "Erro IA", label: "Erro IA" },
];

const STATUS_BADGE_CLASSES: Record<StatusDocumento, string> = {
  Processando: "bg-[var(--info-bg)] text-[var(--info)]",
  Rascunho: "bg-[var(--accent-soft)] text-[var(--accent)]",
  Finalizado: "bg-[var(--success-bg)] text-[var(--success)]",
  "Erro IA": "bg-[var(--danger-bg)] text-[var(--danger)]",
};

const AGENDAMENTO_STATUS_CLASSES: Record<StatusAgendamento, string> = {
  Agendado: "bg-[var(--info-bg)] text-[var(--info)]",
  Concluido: "bg-[var(--success-bg)] text-[var(--success)]",
  Cancelado: "bg-[var(--neutral-bg)] text-[var(--neutral-badge)]",
  Falta: "bg-[var(--danger-bg)] text-[var(--danger)]",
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
  "h-9 w-full rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text-1)] outline-none focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-50";

const textareaClasses =
  "rounded-[10px] border-[var(--border-strong)] bg-[var(--surface)] text-sm leading-relaxed text-[var(--text-1)] placeholder:text-[var(--text-3)] focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] focus-visible:ring-0";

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
  const [objetivosSessao, setObjetivosSessao] = useState("");
  const [recursosUtilizados, setRecursosUtilizados] = useState("");
  const [rotinaAgua, setRotinaAgua] = useState<StatusRotina>("Não informado");
  const [rotinaLanche, setRotinaLanche] =
    useState<StatusRotina>("Não informado");
  const [rotinaBanheiro, setRotinaBanheiro] =
    useState<StatusRotina>("Não informado");
  const [anotacoesBrutas, setAnotacoesBrutas] = useState("");
  const [criando, setCriando] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);

  // Menu popover da linha + Modal Excluir Rascunho
  const [menuAberto, setMenuAberto] = useState<{
    evolucao: Evolucao;
    top: number;
    right: number;
  } | null>(null);
  const [evolucaoParaExcluir, setEvolucaoParaExcluir] =
    useState<Evolucao | null>(null);
  const [excluindoId, setExcluindoId] = useState<string | null>(null);

  useEffect(() => {
    if (!menuAberto) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuAberto(null);
      }
    }

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest("[data-evolucao-menu-popover]") ||
        target?.closest("[data-evolucao-menu-trigger]")
      ) {
        return;
      }
      setMenuAberto(null);
    }

    function handleScroll() {
      setMenuAberto(null);
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("scroll", handleScroll, true);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [menuAberto]);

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
    setObjetivosSessao("");
    setRecursosUtilizados("");
    setRotinaAgua("Não informado");
    setRotinaLanche("Não informado");
    setRotinaBanheiro("Não informado");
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
        objetivos_sessao: objetivosSessao.trim() || null,
        ...(formato === "INFANTIL_ABA"
          ? {
              recursos_utilizados: recursosUtilizados.trim() || null,
              rotina_sessao: {
                agua: rotinaAgua,
                lanche: rotinaLanche,
                banheiro: rotinaBanheiro,
              },
            }
          : {}),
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

  async function handleConfirmarExcluirEvolucao() {
    if (!evolucaoParaExcluir) return;
    setExcluindoId(evolucaoParaExcluir.id);
    setErro(null);
    try {
      await evolucaoService.excluirEvolucao(evolucaoParaExcluir.id);
      setEvolucoes((prev) =>
        prev.filter((item) => item.id !== evolucaoParaExcluir.id)
      );
      setEvolucaoParaExcluir(null);
    } catch (error) {
      if (error instanceof ApiError) {
        setErro(error.detail);
      } else {
        setErro("Não foi possível excluir o rascunho. Tente novamente.");
      }
      setEvolucaoParaExcluir(null);
    } finally {
      setExcluindoId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Histórico de evoluções */}
      <section className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex flex-col gap-3 border-b border-[var(--border)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-sm font-semibold text-[var(--text-1)]">
              Evoluções clínicas
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-3)]">
              Histórico cronológico de sessões, rascunhos, documentos assinados
              e retificações.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!loading && !erro && (
              <span className="text-xs tabular-nums text-[var(--text-3)]">
                {evolucoes.length}{" "}
                {evolucoes.length === 1 ? "registro" : "registros"}
              </span>
            )}

            <select
              aria-label="Filtrar evoluções por status"
              className="h-8 rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text-1)] outline-none focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)]"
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
                className="h-8 rounded-[10px] px-3 text-xs"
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
            className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--danger-bg)] px-5 py-3 text-sm text-[var(--danger)]"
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
          <div className="divide-y divide-[var(--border)]" aria-busy="true">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 items-center gap-4 px-5 py-3.5"
              >
                <div className="col-span-3">
                  <div className="h-3.5 w-28 animate-pulse rounded bg-[var(--surface-2)]" />
                </div>
                <div className="col-span-2">
                  <div className="h-5 w-20 animate-pulse rounded-[7px] bg-[var(--surface-2)]" />
                </div>
                <div className="col-span-5">
                  <div className="h-3.5 w-full animate-pulse rounded bg-[var(--surface-2)]" />
                </div>
                <div className="col-span-2 flex justify-end">
                  <div className="h-3.5 w-14 animate-pulse rounded bg-[var(--surface-2)]" />
                </div>
              </div>
            ))}
          </div>
        ) : evolucoes.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-10 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--primary)]">
              <FileText className="size-5" strokeWidth={1.5} />
            </div>
            <p className="mt-3 text-sm font-medium text-[var(--text-1)]">
              Nenhuma evolução clínica registrada
              {filtroStatus ? ` com status "${filtroStatus}"` : ""}
            </p>
            <p className="mt-1 max-w-sm text-xs text-[var(--text-3)]">
              Registre as anotações de uma sessão para gerar o rascunho clínico
              e assinar o documento.
            </p>
            {!filtroStatus && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="mt-4 rounded-[10px]"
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
                <tr className="border-b border-[var(--border)] bg-[var(--surface-2)]/60 text-xs font-medium text-[var(--text-3)]">
                  <th className="px-5 py-2.5 font-medium">Data</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Formato</th>
                  <th className="px-4 py-2.5 font-medium">Resumo</th>
                  <th className="px-5 py-2.5 text-right font-medium">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {evolucoes.map((ev) => {
                  const previa =
                    ev.texto_final ||
                    ev.rascunho_ia ||
                    ev.anotacoes_brutas ||
                    "Sem conteúdo registrado.";

                  return (
                    <tr
                      key={ev.id}
                      className="transition-colors hover:bg-[var(--surface-2)]"
                    >
                      <td className="px-5 py-3 whitespace-nowrap text-xs tabular-nums text-[var(--text-2)]">
                        {formatarDataHora(ev.created_at)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-[7px] px-2 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASSES[ev.status_documento]}`}
                          >
                            {ev.status_documento === "Processando" && (
                              <Loader2 className="size-3 animate-spin" />
                            )}
                            {ev.status_documento}
                          </span>
                          {ev.evolucao_retificada_id && (
                            <span className="inline-flex items-center rounded-[7px] bg-[var(--neutral-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--neutral-badge)]">
                              Retificação
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center rounded-[7px] bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-2)]">
                          {obterRotuloFormato(ev.formato_documento)}
                        </span>
                      </td>
                      <td className="max-w-md px-4 py-3">
                        <p className="truncate text-xs text-[var(--text-2)]">
                          {previa}
                        </p>
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <Link
                            href={`/evolucoes/${ev.id}`}
                            className="inline-flex items-center rounded-md px-1.5 py-1 text-xs font-semibold text-[var(--primary)] underline-offset-4 hover:underline"
                          >
                            Abrir
                          </Link>
                          {(ev.status_documento === "Rascunho" ||
                            ev.status_documento === "Erro IA") && (
                            <button
                              type="button"
                              data-evolucao-menu-trigger
                              aria-label="Mais ações"
                              aria-haspopup="menu"
                              aria-expanded={menuAberto?.evolucao.id === ev.id}
                              onClick={(event) => {
                                if (menuAberto?.evolucao.id === ev.id) {
                                  setMenuAberto(null);
                                  return;
                                }
                                const rect =
                                  event.currentTarget.getBoundingClientRect();
                                setMenuAberto({
                                  evolucao: ev,
                                  top: rect.bottom + 6,
                                  right: window.innerWidth - rect.right,
                                });
                              }}
                              className="inline-flex size-7 items-center justify-center rounded-[8px] text-[var(--text-3)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--text-1)] outline-none focus-visible:shadow-[var(--focus-ring)]"
                            >
                              <MoreHorizontal
                                className="size-4"
                                strokeWidth={1.75}
                              />
                            </button>
                          )}
                        </div>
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
      <section className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-[var(--text-1)]">
              Agendamentos
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-3)]">
              Sessões registradas na agenda para este paciente.
            </p>
          </div>
          <Link
            href="/agendamentos"
            className="text-xs font-semibold text-[var(--primary)] underline-offset-4 hover:underline"
          >
            Ver agenda completa
          </Link>
        </div>

        {agendamentos.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-[var(--text-3)]">
            Nenhum agendamento registrado para este paciente.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-2)]/60 text-xs font-medium text-[var(--text-3)]">
                  <th className="px-5 py-2.5 font-medium">Data e horário</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-5 py-2.5 font-medium">Observações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {agendamentos.map((ag) => (
                  <tr
                    key={ag.id}
                    className="transition-colors hover:bg-[var(--surface-2)]"
                  >
                    <td className="px-5 py-3 whitespace-nowrap text-xs tabular-nums text-[var(--text-1)]">
                      {formatarDataHora(ag.data_hora_inicio)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-[7px] px-2 py-0.5 text-xs font-medium ${AGENDAMENTO_STATUS_CLASSES[ag.status]}`}
                      >
                        {AGENDAMENTO_STATUS_LABEL[ag.status]}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs text-[var(--text-2)]">
                      {ag.observacoes || (
                        <span className="text-[var(--text-3)]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Menu popover de ações da linha */}
      {menuAberto && (
        <div
          data-evolucao-menu-popover
          role="menu"
          style={{ top: menuAberto.top, right: menuAberto.right }}
          className="fixed z-40 min-w-[176px] rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-1"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const alvo = menuAberto.evolucao;
              setMenuAberto(null);
              setEvolucaoParaExcluir(alvo);
            }}
            className="flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-xs font-medium text-[var(--danger)] transition-colors hover:bg-[var(--danger-bg)] outline-none focus-visible:bg-[var(--danger-bg)]"
          >
            <Trash2 className="size-3.5 shrink-0" strokeWidth={1.75} />
            <span>Excluir rascunho</span>
          </button>
        </div>
      )}

      {/* Modal Confirmar Exclusão de Rascunho */}
      {evolucaoParaExcluir && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-excluir-rascunho-lista"
        >
          <div className="w-full max-w-md overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <h2
                id="titulo-excluir-rascunho-lista"
                className="font-display text-lg font-semibold text-[var(--text-1)]"
              >
                Excluir rascunho?
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-2)]">
                O registro de{" "}
                <span className="font-medium tabular-nums text-[var(--text-1)]">
                  {formatarDataHora(evolucaoParaExcluir.created_at)}
                </span>{" "}
                será removido permanentemente do prontuário.
              </p>
            </div>
            <div className="flex justify-end gap-2 px-5 py-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setEvolucaoParaExcluir(null)}
                disabled={excluindoId !== null}
                className="rounded-[10px]"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => void handleConfirmarExcluirEvolucao()}
                disabled={excluindoId !== null}
                className="rounded-[10px]"
              >
                {excluindoId !== null ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Excluindo...
                  </>
                ) : (
                  "Excluir rascunho"
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Nova Evolução */}
      {modalAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-nova-evolucao"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
              <div>
                <h2
                  id="titulo-nova-evolucao"
                  className="font-display text-lg font-semibold text-[var(--text-1)]"
                >
                  Nova evolução clínica
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-3)]">
                  As anotações são armazenadas com criptografia e o rascunho é
                  estruturado em segundo plano para revisão.
                </p>
              </div>
              <button
                type="button"
                onClick={fecharModalNova}
                className="rounded-md p-1 text-[var(--text-3)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-1)]"
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleCriarEvolucao} className="space-y-4 p-5">
              {erroForm && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{erroForm}</span>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="formato-evolucao"
                    className="text-xs font-medium text-[var(--text-2)]"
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
                    {FORMATOS_OPCOES.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="agendamento-evolucao"
                    className="text-xs font-medium text-[var(--text-2)]"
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
                  htmlFor="objetivos-sessao"
                  className="text-xs font-medium text-[var(--text-2)]"
                >
                  Objetivos da sessão (opcional)
                </label>
                <Input
                  id="objetivos-sessao"
                  placeholder="Ex.: Controle inibitório, manejo de ansiedade, contato visual..."
                  value={objetivosSessao}
                  onChange={(e) => setObjetivosSessao(e.target.value)}
                  disabled={criando}
                  className="h-9 rounded-[10px] border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] focus-visible:ring-0"
                />
              </div>

              {formato === "INFANTIL_ABA" && (
                <div className="space-y-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)]/50 p-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="recursos-utilizados"
                      className="text-xs font-medium text-[var(--text-2)]"
                    >
                      Recursos utilizados (opcional)
                    </label>
                    <Input
                      id="recursos-utilizados"
                      placeholder="Ex.: Jogo Lança Fichas, cartões visuais, blocos de montar..."
                      value={recursosUtilizados}
                      onChange={(e) => setRecursosUtilizados(e.target.value)}
                      disabled={criando}
                      className="h-9 rounded-[10px] border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] focus-visible:ring-0"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-[var(--text-2)]">
                      Rotina da sessão
                    </p>
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="space-y-1">
                        <label
                          htmlFor="rotina-agua"
                          className="block text-[11px] text-[var(--text-3)]"
                        >
                          Água
                        </label>
                        <select
                          id="rotina-agua"
                          className={selectClasses}
                          value={rotinaAgua}
                          onChange={(e) =>
                            setRotinaAgua(e.target.value as StatusRotina)
                          }
                          disabled={criando}
                        >
                          {ROTINA_OPCOES.map((op) => (
                            <option key={op} value={op}>
                              {op}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="rotina-lanche"
                          className="block text-[11px] text-[var(--text-3)]"
                        >
                          Lanche
                        </label>
                        <select
                          id="rotina-lanche"
                          className={selectClasses}
                          value={rotinaLanche}
                          onChange={(e) =>
                            setRotinaLanche(e.target.value as StatusRotina)
                          }
                          disabled={criando}
                        >
                          {ROTINA_OPCOES.map((op) => (
                            <option key={op} value={op}>
                              {op}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="rotina-banheiro"
                          className="block text-[11px] text-[var(--text-3)]"
                        >
                          Banheiro
                        </label>
                        <select
                          id="rotina-banheiro"
                          className={selectClasses}
                          value={rotinaBanheiro}
                          onChange={(e) =>
                            setRotinaBanheiro(e.target.value as StatusRotina)
                          }
                          disabled={criando}
                        >
                          {ROTINA_OPCOES.map((op) => (
                            <option key={op} value={op}>
                              {op}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="anotacoes-brutas"
                  className="text-xs font-medium text-[var(--text-2)]"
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
                  className={textareaClasses}
                  required
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={fecharModalNova}
                  disabled={criando}
                  className="rounded-[10px]"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={criando}
                  className="rounded-[10px]"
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
