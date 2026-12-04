"use client";

import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Power,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";

import { EvolucoesPacienteSection } from "@/components/EvolucoesPacienteSection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { evolucaoService } from "@/services/evolucao";
import { pacientesService } from "@/services/pacientes";
import type { Paciente, PacienteUpdate } from "@/types/api";

const AVATAR_TONES = [
  "bg-[var(--primary-soft)] text-[var(--primary)]",
  "bg-[var(--accent-soft)] text-[var(--accent)]",
  "bg-[var(--info-bg)] text-[var(--info)]",
  "bg-[var(--success-bg)] text-[var(--success)]",
];

function obterIniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
}

function obterTomAvatar(nome: string): string {
  let hash = 0;
  for (let i = 0; i < nome.length; i += 1) {
    hash = (hash * 31 + nome.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function formatarData(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(iso));
}

function formatarDataSomenteDia(isoDate: string | null): string {
  if (!isoDate) return "—";
  const partes = isoDate.split("-");
  if (partes.length === 3) {
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  }
  return formatarData(isoDate);
}

const inputClasses =
  "rounded-[10px] border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] focus-visible:ring-0";

function PacienteDetalheContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const pacienteId = params.id;

  const [paciente, setPaciente] = useState<Paciente | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [alternandoStatus, setAlternandoStatus] = useState(false);

  // Menu dropdown de ações secundárias/destrutivas do cabeçalho
  const [menuAcoesAberto, setMenuAcoesAberto] = useState(false);
  const menuAcoesRef = useRef<HTMLDivElement | null>(null);

  // Exclusão híbrida (verifica guarda legal CFP)
  const [possuiFinalizada, setPossuiFinalizada] = useState(false);
  const [modalExcluirAberto, setModalExcluirAberto] = useState(false);
  const [excluindoPaciente, setExcluindoPaciente] = useState(false);
  const [erroExcluir, setErroExcluir] = useState<string | null>(null);

  useEffect(() => {
    if (!menuAcoesAberto) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuAcoesAberto(false);
      }
    }

    function handleClickOutside(event: MouseEvent) {
      if (
        menuAcoesRef.current &&
        !menuAcoesRef.current.contains(event.target as Node)
      ) {
        setMenuAcoesAberto(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [menuAcoesAberto]);

  // Controle do modal Nova Evolução a partir do cabeçalho
  const [modalNovaEvolucaoAberto, setModalNovaEvolucaoAberto] = useState(false);

  // Modal Editar Paciente
  const [modalEditarAberto, setModalEditarAberto] = useState(false);
  const [nomeCompleto, setNomeCompleto] = useState("");
  const [telefone, setTelefone] = useState("");
  const [dataNascimento, setDataNascimento] = useState("");
  const [documentoIdentificacao, setDocumentoIdentificacao] = useState("");
  const [responsavelLegal, setResponsavelLegal] = useState("");
  const [queixaPrincipal, setQueixaPrincipal] = useState("");
  const [objetivosTerapeuticos, setObjetivosTerapeuticos] = useState("");
  const [registroEncerramento, setRegistroEncerramento] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    Promise.all([
      pacientesService.obterPaciente(pacienteId),
      evolucaoService
        .listarEvolucoesPaciente(pacienteId, {
          status_documento: "Finalizado",
          limit: 1,
        })
        .catch(() => []),
    ])
      .then(([dados, finalizadas]) => {
        if (!ativo) return;
        setPaciente(dados);
        setPossuiFinalizada(finalizadas.length > 0);
        setErro(null);
      })
      .catch((error) => {
        if (!ativo) return;
        if (error instanceof ApiError) {
          setErro(error.detail);
        } else {
          setErro("Não foi possível carregar os dados do paciente.");
        }
      })
      .finally(() => {
        if (ativo) setLoading(false);
      });

    return () => {
      ativo = false;
    };
  }, [pacienteId]);

  function abrirModalEditar() {
    if (!paciente) return;
    setNomeCompleto(paciente.nome_completo);
    setTelefone(paciente.telefone ?? "");
    setDataNascimento(paciente.data_nascimento ?? "");
    setDocumentoIdentificacao(paciente.documento_identificacao ?? "");
    setResponsavelLegal(paciente.responsavel_legal ?? "");
    setQueixaPrincipal(paciente.queixa_principal ?? "");
    setObjetivosTerapeuticos(paciente.objetivos_terapeuticos ?? "");
    setRegistroEncerramento(paciente.registro_encerramento ?? "");
    setErroForm(null);
    setModalEditarAberto(true);
  }

  async function handleSalvarEdicao(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!paciente) return;
    setErroForm(null);

    const novoNome = nomeCompleto.trim();
    if (!novoNome) {
      setErroForm("O nome completo não pode ficar vazio.");
      return;
    }

    const payload: PacienteUpdate = {};
    const novoTelefone = telefone.trim() || null;
    const novaDataNasc = dataNascimento || null;
    const novoDoc = documentoIdentificacao.trim() || null;
    const novoResp = responsavelLegal.trim() || null;
    const novaQueixa = queixaPrincipal.trim() || null;
    const novosObjetivos = objetivosTerapeuticos.trim() || null;
    const novoEncerramento = registroEncerramento.trim() || null;

    if (novoNome !== paciente.nome_completo) {
      payload.nome_completo = novoNome;
    }
    if (novoTelefone !== (paciente.telefone ?? null)) {
      payload.telefone = novoTelefone;
    }
    if (novaDataNasc !== (paciente.data_nascimento ?? null)) {
      payload.data_nascimento = novaDataNasc;
    }
    if (novoDoc !== (paciente.documento_identificacao ?? null)) {
      payload.documento_identificacao = novoDoc;
    }
    if (novoResp !== (paciente.responsavel_legal ?? null)) {
      payload.responsavel_legal = novoResp;
    }
    if (novaQueixa !== (paciente.queixa_principal ?? null)) {
      payload.queixa_principal = novaQueixa;
    }
    if (novosObjetivos !== (paciente.objetivos_terapeuticos ?? null)) {
      payload.objetivos_terapeuticos = novosObjetivos;
    }
    if (novoEncerramento !== (paciente.registro_encerramento ?? null)) {
      payload.registro_encerramento = novoEncerramento;
    }

    if (Object.keys(payload).length === 0) {
      setModalEditarAberto(false);
      return;
    }

    setSalvando(true);
    try {
      const atualizado = await pacientesService.atualizarPaciente(
        paciente.id,
        payload
      );
      setPaciente(atualizado);
      setModalEditarAberto(false);
    } catch (error) {
      if (error instanceof ApiError) {
        setErroForm(error.detail);
      } else {
        setErroForm("Não foi possível salvar as alterações.");
      }
    } finally {
      setSalvando(false);
    }
  }

  async function handleAlternarStatus() {
    if (!paciente) return;
    setAlternandoStatus(true);
    setErro(null);
    try {
      const atualizado = await pacientesService.atualizarPaciente(paciente.id, {
        ativo: !paciente.ativo,
      });
      setPaciente(atualizado);
    } catch (error) {
      if (error instanceof ApiError) {
        setErro(error.detail);
      } else {
        setErro("Não foi possível atualizar o status do paciente.");
      }
    } finally {
      setAlternandoStatus(false);
    }
  }

  async function handleConfirmarExcluirPaciente() {
    if (!paciente) return;
    setExcluindoPaciente(true);
    setErroExcluir(null);
    try {
      await pacientesService.excluirPaciente(paciente.id);
      router.replace("/pacientes");
    } catch (error) {
      if (error instanceof ApiError) {
        setErroExcluir(error.detail);
      } else {
        setErroExcluir("Não foi possível excluir o paciente. Tente novamente.");
      }
    } finally {
      setExcluindoPaciente(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[1400px] space-y-6" aria-busy="true">
        <div className="h-4 w-36 animate-pulse rounded bg-[var(--surface-2)]" />
        <div className="flex items-center gap-3.5">
          <div className="size-11 animate-pulse rounded-full bg-[var(--surface-2)]" />
          <div className="space-y-2">
            <div className="h-7 w-64 animate-pulse rounded bg-[var(--surface-2)]" />
            <div className="h-4 w-48 animate-pulse rounded bg-[var(--surface-2)]" />
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-36 animate-pulse rounded-[14px] border border-[var(--border)] bg-[var(--surface)]" />
          <div className="h-36 animate-pulse rounded-[14px] border border-[var(--border)] bg-[var(--surface)]" />
        </div>
        <div className="h-64 animate-pulse rounded-[14px] border border-[var(--border)] bg-[var(--surface)]" />
      </div>
    );
  }

  if (!paciente) {
    return (
      <div className="mx-auto max-w-[1400px] space-y-4">
        <Link
          href="/pacientes"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-3)] transition-colors hover:text-[var(--text-1)]"
        >
          <ArrowLeft className="size-3.5" />
          Voltar para pacientes
        </Link>

        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-[14px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-5 py-4 text-sm text-[var(--danger)]"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{erro ?? "Paciente não encontrado."}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <Link
        href="/pacientes"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-3)] transition-colors hover:text-[var(--text-1)]"
      >
        <ArrowLeft className="size-3.5" />
        Voltar para pacientes
      </Link>

      {/* Cabeçalho do prontuário */}
      <header className="flex flex-col gap-4 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5 sm:items-center">
          <span
            aria-hidden="true"
            className={`flex size-11 shrink-0 items-center justify-center rounded-full font-display text-sm font-semibold ${obterTomAvatar(paciente.nome_completo)}`}
          >
            {obterIniciais(paciente.nome_completo)}
          </span>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-[28px] leading-tight font-semibold tracking-[-0.02em] text-[var(--text-1)]">
                {paciente.nome_completo}
              </h1>
              <span
                className={
                  paciente.ativo
                    ? "inline-flex items-center rounded-[7px] bg-[var(--success-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--success)]"
                    : "inline-flex items-center rounded-[7px] bg-[var(--neutral-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--neutral-badge)]"
                }
              >
                {paciente.ativo ? "Ativo" : "Inativo"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-3)]">
              <span className="tabular-nums">
                {paciente.telefone || "Sem telefone"}
              </span>
              {paciente.data_nascimento && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Nasc.: {formatarDataSomenteDia(paciente.data_nascimento)}
                  </span>
                </>
              )}
              {paciente.documento_identificacao && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Doc.: {paciente.documento_identificacao}
                  </span>
                </>
              )}
              {paciente.responsavel_legal && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Responsável: {paciente.responsavel_legal}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                Cadastro em {formatarData(paciente.created_at)}
              </span>
            </div>
          </div>
        </div>

        {/* Hierarquia limpa: Editar cadastro + Nova evolução + Menu (⋯) */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={abrirModalEditar}
            className="h-9 rounded-[10px] px-3.5 text-sm"
          >
            <Pencil className="size-3.5" strokeWidth={1.75} />
            Editar cadastro
          </Button>

          <Button
            type="button"
            onClick={() => setModalNovaEvolucaoAberto(true)}
            className="h-9 rounded-[10px] px-4 text-sm"
          >
            <Plus className="size-4" strokeWidth={2} />
            Nova evolução
          </Button>

          <div ref={menuAcoesRef} className="relative">
            <button
              type="button"
              aria-label="Mais ações do prontuário"
              aria-haspopup="menu"
              aria-expanded={menuAcoesAberto}
              onClick={() => setMenuAcoesAberto((aberto) => !aberto)}
              className="inline-flex size-9 items-center justify-center rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-2)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-1)] outline-none focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)]"
            >
              <MoreHorizontal className="size-4" strokeWidth={1.75} />
            </button>

            {menuAcoesAberto && (
              <div
                role="menu"
                className="absolute top-full right-0 z-30 mt-1.5 min-w-[196px] rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-1"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={alternandoStatus}
                  onClick={() => {
                    setMenuAcoesAberto(false);
                    void handleAlternarStatus();
                  }}
                  className="flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-xs font-medium text-[var(--text-1)] transition-colors hover:bg-[var(--surface-2)] disabled:opacity-50 outline-none focus-visible:bg-[var(--surface-2)]"
                >
                  {alternandoStatus ? (
                    <Loader2 className="size-3.5 shrink-0 animate-spin" />
                  ) : (
                    <Power
                      className="size-3.5 shrink-0 text-[var(--text-3)]"
                      strokeWidth={1.75}
                    />
                  )}
                  <span>{paciente.ativo ? "Inativar" : "Reativar"}</span>
                </button>

                <div
                  role="separator"
                  className="my-1 h-px bg-[var(--border)]"
                />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuAcoesAberto(false);
                    setErroExcluir(null);
                    setModalExcluirAberto(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-xs font-medium text-[var(--danger)] transition-colors hover:bg-[var(--danger-bg)] outline-none focus-visible:bg-[var(--danger-bg)]"
                >
                  <Trash2 className="size-3.5 shrink-0" strokeWidth={1.75} />
                  <span>Excluir paciente</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {erro && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-[14px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-4 py-3 text-sm text-[var(--danger)]"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      {/* Queixa principal e Objetivos terapêuticos em 2 colunas */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="text-[13px] font-medium text-[var(--text-2)]">
            Queixa principal
          </h2>
          <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-1)]">
            {paciente.queixa_principal || (
              <span className="text-[var(--text-3)]">
                Nenhuma queixa principal registrada.
              </span>
            )}
          </p>
        </section>

        <section className="rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="text-[13px] font-medium text-[var(--text-2)]">
            Objetivos terapêuticos
          </h2>
          <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-1)]">
            {paciente.objetivos_terapeuticos || (
              <span className="text-[var(--text-3)]">
                Nenhum objetivo terapêutico registrado.
              </span>
            )}
          </p>
        </section>
      </div>

      {/* Registro de encaminhamento / encerramento (exibido apenas quando preenchido) */}
      {paciente.registro_encerramento && (
        <section className="rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="text-[13px] font-medium text-[var(--text-2)]">
            Registro de encaminhamento / encerramento
          </h2>
          <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-1)]">
            {paciente.registro_encerramento}
          </p>
        </section>
      )}

      {/* Histórico de evoluções e agendamentos */}
      <EvolucoesPacienteSection
        pacienteId={paciente.id}
        modalAbertoExterno={modalNovaEvolucaoAberto}
        onAbrirModalExterno={() => setModalNovaEvolucaoAberto(true)}
        onFecharModalExterno={() => setModalNovaEvolucaoAberto(false)}
      />

      {/* Modal Exclusão Híbrida de Paciente */}
      {modalExcluirAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-excluir-paciente"
        >
          <div className="w-full max-w-md overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
            {possuiFinalizada ? (
              <>
                <div className="flex items-start gap-3 border-b border-[var(--border)] px-5 py-4">
                  <ShieldAlert
                    className="mt-0.5 size-5 shrink-0 text-[var(--warning)]"
                    strokeWidth={1.75}
                  />
                  <div>
                    <h2
                      id="titulo-excluir-paciente"
                      className="font-display text-lg font-semibold text-[var(--text-1)]"
                    >
                      Prontuário protegido por guarda legal
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-2)]">
                      Este paciente possui evoluções clínicas assinadas e não
                      pode ser excluído permanentemente, conforme as normas do
                      CFP e a Lei 13.787/2018. Utilize a opção{" "}
                      <span className="font-semibold text-[var(--text-1)]">
                        Inativar
                      </span>{" "}
                      para arquivar o prontuário.
                    </p>
                  </div>
                </div>
                <div className="flex justify-end gap-2 px-5 py-4">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setModalExcluirAberto(false)}
                    className="rounded-[10px]"
                  >
                    Fechar
                  </Button>
                  {paciente.ativo && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setModalExcluirAberto(false);
                        void handleAlternarStatus();
                      }}
                      className="rounded-[10px]"
                    >
                      Inativar prontuário
                    </Button>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="border-b border-[var(--border)] px-5 py-4">
                  <h2
                    id="titulo-excluir-paciente"
                    className="font-display text-lg font-semibold text-[var(--text-1)]"
                  >
                    Excluir paciente permanentemente?
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-2)]">
                    O cadastro de{" "}
                    <span className="font-semibold text-[var(--text-1)]">
                      {paciente.nome_completo}
                    </span>
                    , os agendamentos vinculados e eventuais rascunhos não
                    assinados serão removidos de forma permanente. Esta ação não
                    pode ser desfeita.
                  </p>
                </div>

                {erroExcluir && (
                  <div className="px-5 pt-4">
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-xs text-[var(--danger)]"
                    >
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                      <span>{erroExcluir}</span>
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 px-5 py-4">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setModalExcluirAberto(false)}
                    disabled={excluindoPaciente}
                    className="rounded-[10px]"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => void handleConfirmarExcluirPaciente()}
                    disabled={excluindoPaciente}
                    className="rounded-[10px]"
                  >
                    {excluindoPaciente ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Excluindo...
                      </>
                    ) : (
                      "Excluir permanentemente"
                    )}
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal Editar Cadastro */}
      {modalEditarAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-editar-paciente"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
              <div>
                <h2
                  id="titulo-editar-paciente"
                  className="font-display text-lg font-semibold text-[var(--text-1)]"
                >
                  Editar cadastro
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-3)]">
                  Atualize os dados cadastrais e o contexto clínico do paciente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalEditarAberto(false)}
                className="rounded-md p-1 text-[var(--text-3)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-1)]"
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSalvarEdicao} className="space-y-4 p-5">
              {erroForm && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-bg)] px-3.5 py-2.5 text-sm text-[var(--danger)]"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{erroForm}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="edit_nome"
                  className="text-xs font-medium text-[var(--text-2)]"
                >
                  Nome completo *
                </label>
                <Input
                  id="edit_nome"
                  value={nomeCompleto}
                  onChange={(e) => setNomeCompleto(e.target.value)}
                  disabled={salvando}
                  className={`h-9 ${inputClasses}`}
                  required
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="edit_telefone"
                    className="text-xs font-medium text-[var(--text-2)]"
                  >
                    Telefone
                  </label>
                  <Input
                    id="edit_telefone"
                    value={telefone}
                    onChange={(e) => setTelefone(e.target.value)}
                    disabled={salvando}
                    className={`h-9 ${inputClasses}`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="edit_data_nascimento"
                    className="text-xs font-medium text-[var(--text-2)]"
                  >
                    Data de nascimento
                  </label>
                  <Input
                    id="edit_data_nascimento"
                    type="date"
                    value={dataNascimento}
                    onChange={(e) => setDataNascimento(e.target.value)}
                    disabled={salvando}
                    className={`h-9 tabular-nums ${inputClasses}`}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="edit_documento"
                    className="text-xs font-medium text-[var(--text-2)]"
                  >
                    CPF / RG
                  </label>
                  <Input
                    id="edit_documento"
                    placeholder="Ex.: 000.000.000-00"
                    value={documentoIdentificacao}
                    onChange={(e) => setDocumentoIdentificacao(e.target.value)}
                    disabled={salvando}
                    className={`h-9 tabular-nums ${inputClasses}`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="edit_responsavel"
                    className="text-xs font-medium text-[var(--text-2)]"
                  >
                    Responsável legal (se menor)
                  </label>
                  <Input
                    id="edit_responsavel"
                    placeholder="Nome do responsável"
                    value={responsavelLegal}
                    onChange={(e) => setResponsavelLegal(e.target.value)}
                    disabled={salvando}
                    className={`h-9 ${inputClasses}`}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit_queixa"
                  className="text-xs font-medium text-[var(--text-2)]"
                >
                  Queixa principal
                </label>
                <Textarea
                  id="edit_queixa"
                  rows={3}
                  value={queixaPrincipal}
                  onChange={(e) => setQueixaPrincipal(e.target.value)}
                  disabled={salvando}
                  className={inputClasses}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit_objetivos"
                  className="text-xs font-medium text-[var(--text-2)]"
                >
                  Objetivos terapêuticos
                </label>
                <Textarea
                  id="edit_objetivos"
                  rows={3}
                  value={objetivosTerapeuticos}
                  onChange={(e) => setObjetivosTerapeuticos(e.target.value)}
                  disabled={salvando}
                  className={inputClasses}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit_encerramento"
                  className="text-xs font-medium text-[var(--text-2)]"
                >
                  Registro de encaminhamento / encerramento
                </label>
                <Textarea
                  id="edit_encerramento"
                  rows={3}
                  placeholder="Alta clínica, encaminhamento ou motivo de encerramento (opcional)..."
                  value={registroEncerramento}
                  onChange={(e) => setRegistroEncerramento(e.target.value)}
                  disabled={salvando}
                  className={inputClasses}
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setModalEditarAberto(false)}
                  disabled={salvando}
                  className="rounded-[10px]"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={salvando}
                  className="rounded-[10px]"
                >
                  {salvando ? (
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

export default function PacienteDetalhePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex max-w-[1400px] items-center justify-center py-20 text-sm text-[var(--text-3)]">
          <Loader2 className="mr-2 size-4 animate-spin" />
          Carregando prontuário...
        </div>
      }
    >
      <PacienteDetalheContent />
    </Suspense>
  );
}
