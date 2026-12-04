"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, Loader2, Plus, Search, Users, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { pacientesService } from "@/services/pacientes";
import type { Paciente } from "@/types/api";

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

function formatarDataCurta(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(iso));
}

const inputClasses =
  "rounded-[10px] border-[var(--border-strong)] bg-[var(--surface)] text-sm text-[var(--text-1)] placeholder:text-[var(--text-3)] focus-visible:border-[var(--primary)] focus-visible:shadow-[var(--focus-ring)] focus-visible:ring-0";

export default function PacientesPageClient() {
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [busca, setBusca] = useState("");
  const [buscaDebounced, setBuscaDebounced] = useState("");
  const [exibirInativos, setExibirInativos] = useState(false);

  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Modal Novo Paciente
  const [modalAberto, setModalAberto] = useState(false);
  const [nomeCompleto, setNomeCompleto] = useState("");
  const [telefone, setTelefone] = useState("");
  const [dataNascimento, setDataNascimento] = useState("");
  const [documentoIdentificacao, setDocumentoIdentificacao] = useState("");
  const [responsavelLegal, setResponsavelLegal] = useState("");
  const [queixaPrincipal, setQueixaPrincipal] = useState("");
  const [objetivosTerapeuticos, setObjetivosTerapeuticos] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setBuscaDebounced(busca);
    }, 300);
    return () => clearTimeout(timer);
  }, [busca]);

  useEffect(() => {
    let ativo = true;
    pacientesService
      .listarPacientes({
        busca: buscaDebounced || undefined,
        apenas_ativos: !exibirInativos,
        limit: 100,
      })
      .then((lista) => {
        if (!ativo) return;
        setPacientes(lista);
        setErro(null);
      })
      .catch((error) => {
        if (!ativo) return;
        if (error instanceof ApiError) {
          setErro(error.detail);
        } else {
          setErro("Não foi possível carregar os pacientes. Tente novamente.");
        }
      })
      .finally(() => {
        if (ativo) setLoading(false);
      });

    return () => {
      ativo = false;
    };
  }, [buscaDebounced, exibirInativos, reloadKey]);

  function recarregarPacientes() {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }

  function abrirModal() {
    setNomeCompleto("");
    setTelefone("");
    setDataNascimento("");
    setDocumentoIdentificacao("");
    setResponsavelLegal("");
    setQueixaPrincipal("");
    setObjetivosTerapeuticos("");
    setErroForm(null);
    setModalAberto(true);
  }

  async function handleCriarPaciente(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErroForm(null);

    if (!nomeCompleto.trim()) {
      setErroForm("O nome completo do paciente é obrigatório.");
      return;
    }

    setSalvando(true);
    try {
      await pacientesService.criarPaciente({
        nome_completo: nomeCompleto.trim(),
        telefone: telefone.trim() || null,
        data_nascimento: dataNascimento || null,
        documento_identificacao: documentoIdentificacao.trim() || null,
        responsavel_legal: responsavelLegal.trim() || null,
        queixa_principal: queixaPrincipal.trim() || null,
        objetivos_terapeuticos: objetivosTerapeuticos.trim() || null,
      });
      setModalAberto(false);
      recarregarPacientes();
    } catch (error) {
      if (error instanceof ApiError) {
        setErroForm(error.detail);
      } else {
        setErroForm("Erro ao cadastrar paciente. Tente novamente.");
      }
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[30px] leading-tight font-semibold tracking-[-0.02em] text-[var(--text-1)]">
            Pacientes
          </h1>
          <p className="mt-1 text-sm text-[var(--text-2)]">
            Prontuários cadastrados e histórico de acompanhamento clínico.
          </p>
        </div>

        <Button
          type="button"
          onClick={abrirModal}
          className="h-9 rounded-[10px] px-4"
        >
          <Plus className="size-4" strokeWidth={2} />
          Novo paciente
        </Button>
      </div>

      {/* Barra de busca e filtro */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--text-3)]"
            strokeWidth={1.75}
          />
          <Input
            type="search"
            placeholder="Buscar por nome..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className={`h-9 pl-9 ${inputClasses}`}
            aria-label="Buscar paciente por nome"
          />
        </div>

        <div className="flex items-center justify-between gap-4 sm:justify-end">
          {!loading && !erro && (
            <span className="text-xs tabular-nums text-[var(--text-3)]">
              {pacientes.length}{" "}
              {pacientes.length === 1 ? "registro" : "registros"}
            </span>
          )}

          <div
            className="inline-flex rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-xs"
            role="group"
            aria-label="Filtrar por status"
          >
            <button
              type="button"
              onClick={() => {
                if (exibirInativos) {
                  setLoading(true);
                  setExibirInativos(false);
                }
              }}
              className={
                !exibirInativos
                  ? "rounded-[8px] bg-[var(--surface)] px-3 py-1 font-semibold text-[var(--primary)]"
                  : "rounded-[8px] px-3 py-1 font-medium text-[var(--text-2)] transition-colors hover:text-[var(--text-1)]"
              }
            >
              Ativos
            </button>
            <button
              type="button"
              onClick={() => {
                if (!exibirInativos) {
                  setLoading(true);
                  setExibirInativos(true);
                }
              }}
              className={
                exibirInativos
                  ? "rounded-[8px] bg-[var(--surface)] px-3 py-1 font-semibold text-[var(--primary)]"
                  : "rounded-[8px] px-3 py-1 font-medium text-[var(--text-2)] transition-colors hover:text-[var(--text-1)]"
              }
            >
              Todos
            </button>
          </div>
        </div>
      </div>

      {/* Erro */}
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
            onClick={recarregarPacientes}
          >
            Tentar novamente
          </Button>
        </div>
      )}

      {/* Superfície da tabela */}
      <div className="overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
        {loading ? (
          <div className="divide-y divide-[var(--border)]" aria-busy="true">
            <div className="grid grid-cols-12 gap-4 bg-[var(--surface-2)]/60 px-4 py-2.5 text-xs font-medium text-[var(--text-3)]">
              <div className="col-span-5">Nome</div>
              <div className="col-span-2">Status</div>
              <div className="col-span-3">Contato</div>
              <div className="col-span-2 text-right">Ação</div>
            </div>
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 items-center gap-4 px-4 py-3"
              >
                <div className="col-span-5 flex items-center gap-3">
                  <div className="size-8 shrink-0 animate-pulse rounded-full bg-[var(--surface-2)]" />
                  <div className="space-y-1.5">
                    <div className="h-4 w-40 animate-pulse rounded bg-[var(--surface-2)]" />
                    <div className="h-3 w-56 animate-pulse rounded bg-[var(--surface-2)]" />
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="h-5 w-14 animate-pulse rounded-[7px] bg-[var(--surface-2)]" />
                </div>
                <div className="col-span-3">
                  <div className="h-3.5 w-28 animate-pulse rounded bg-[var(--surface-2)]" />
                </div>
                <div className="col-span-2 flex justify-end">
                  <div className="h-3.5 w-24 animate-pulse rounded bg-[var(--surface-2)]" />
                </div>
              </div>
            ))}
          </div>
        ) : pacientes.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--primary)]">
              <Users className="size-5" strokeWidth={1.5} />
            </div>
            <p className="mt-3 text-sm font-semibold text-[var(--text-1)]">
              Nenhum paciente encontrado
            </p>
            <p className="mt-1 max-w-sm text-xs text-[var(--text-3)]">
              {buscaDebounced
                ? "Nenhum registro corresponde à busca informada."
                : "Cadastre o primeiro paciente para iniciar o acompanhamento clínico."}
            </p>
            {!buscaDebounced && (
              <Button
                type="button"
                size="sm"
                className="mt-4 rounded-[10px]"
                onClick={abrirModal}
              >
                <Plus className="size-4" />
                Novo paciente
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-2)]/60 text-xs font-medium text-[var(--text-3)]">
                  <th className="px-4 py-2.5 font-medium">Nome</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Contato</th>
                  <th className="hidden px-4 py-2.5 font-medium md:table-cell">
                    Cadastro
                  </th>
                  <th className="px-4 py-2.5 text-right font-medium">
                    Prontuário
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {pacientes.map((paciente) => (
                  <tr
                    key={paciente.id}
                    className="transition-colors hover:bg-[var(--surface-2)]"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span
                          aria-hidden="true"
                          className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${obterTomAvatar(paciente.nome_completo)}`}
                        >
                          {obterIniciais(paciente.nome_completo)}
                        </span>
                        <div className="min-w-0">
                          <Link
                            href={`/pacientes/${paciente.id}`}
                            className="block font-medium text-[var(--text-1)] transition-colors hover:text-[var(--primary)]"
                          >
                            {paciente.nome_completo}
                          </Link>
                          {paciente.queixa_principal && (
                            <p className="mt-0.5 max-w-md truncate text-xs text-[var(--text-3)]">
                              {paciente.queixa_principal}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={
                          paciente.ativo
                            ? "inline-flex items-center rounded-[7px] bg-[var(--success-bg)] px-2 py-0.5 text-xs font-medium text-[var(--success)]"
                            : "inline-flex items-center rounded-[7px] bg-[var(--neutral-bg)] px-2 py-0.5 text-xs font-medium text-[var(--neutral-badge)]"
                        }
                      >
                        {paciente.ativo ? "Ativo" : "Inativo"}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs tabular-nums text-[var(--text-2)]">
                      {paciente.telefone || "—"}
                    </td>
                    <td className="hidden px-4 py-3 whitespace-nowrap text-xs tabular-nums text-[var(--text-3)] md:table-cell">
                      {formatarDataCurta(paciente.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Link
                        href={`/pacientes/${paciente.id}`}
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
      </div>

      {/* Modal Novo Paciente */}
      {modalAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-novo-paciente"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[14px] border border-[var(--border)] bg-[var(--surface)]">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
              <div>
                <h2
                  id="titulo-novo-paciente"
                  className="font-display text-lg font-semibold text-[var(--text-1)]"
                >
                  Novo paciente
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-3)]">
                  Queixa principal e objetivos terapêuticos são armazenados com
                  criptografia.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalAberto(false)}
                className="rounded-md p-1 text-[var(--text-3)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text-1)]"
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleCriarPaciente} className="space-y-4 p-5">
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
                  htmlFor="nome_completo"
                  className="text-xs font-medium text-[var(--text-2)]"
                >
                  Nome completo *
                </label>
                <Input
                  id="nome_completo"
                  placeholder="Ex.: Ana Carolina Silva"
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
                    htmlFor="telefone"
                    className="text-xs font-medium text-[var(--text-2)]"
                  >
                    Telefone
                  </label>
                  <Input
                    id="telefone"
                    placeholder="Ex.: (61) 99999-0000"
                    value={telefone}
                    onChange={(e) => setTelefone(e.target.value)}
                    disabled={salvando}
                    className={`h-9 ${inputClasses}`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="data_nascimento"
                    className="text-xs font-medium text-[var(--text-2)]"
                  >
                    Data de nascimento
                  </label>
                  <Input
                    id="data_nascimento"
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
                    htmlFor="documento_identificacao"
                    className="text-xs font-medium text-[var(--text-2)]"
                  >
                    CPF / RG
                  </label>
                  <Input
                    id="documento_identificacao"
                    placeholder="Ex.: 000.000.000-00"
                    value={documentoIdentificacao}
                    onChange={(e) => setDocumentoIdentificacao(e.target.value)}
                    disabled={salvando}
                    className={`h-9 tabular-nums ${inputClasses}`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="responsavel_legal"
                    className="text-xs font-medium text-[var(--text-2)]"
                  >
                    Responsável legal (se menor)
                  </label>
                  <Input
                    id="responsavel_legal"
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
                  htmlFor="queixa_principal"
                  className="text-xs font-medium text-[var(--text-2)]"
                >
                  Queixa principal
                </label>
                <Textarea
                  id="queixa_principal"
                  placeholder="Resumo da demanda trazida pelo paciente..."
                  rows={3}
                  value={queixaPrincipal}
                  onChange={(e) => setQueixaPrincipal(e.target.value)}
                  disabled={salvando}
                  className={inputClasses}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="objetivos_terapeuticos"
                  className="text-xs font-medium text-[var(--text-2)]"
                >
                  Objetivos terapêuticos
                </label>
                <Textarea
                  id="objetivos_terapeuticos"
                  placeholder="Metas definidas para o processo terapêutico..."
                  rows={3}
                  value={objetivosTerapeuticos}
                  onChange={(e) => setObjetivosTerapeuticos(e.target.value)}
                  disabled={salvando}
                  className={inputClasses}
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setModalAberto(false)}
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
                    "Cadastrar paciente"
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
