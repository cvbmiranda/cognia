"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, Loader2, Plus, Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { pacientesService } from "@/services/pacientes";
import type { Paciente } from "@/types/api";

function formatarDataCurta(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(iso));
}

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
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Cabeçalho enxuto */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#18181B]">
            Pacientes
          </h1>
          <p className="mt-1 text-sm text-[#52525B]">
            Prontuários cadastrados e histórico de acompanhamento clínico.
          </p>
        </div>

        <Button
          type="button"
          onClick={abrirModal}
          className="h-9 rounded-md bg-[#1E3A34] px-3.5 text-sm font-medium text-white hover:bg-[#162B26]"
        >
          <Plus className="size-4" />
          Novo paciente
        </Button>
      </div>

      {/* Barra de busca e filtro em linha única no desktop */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#71717A]" />
          <Input
            type="search"
            placeholder="Buscar por nome..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="h-9 rounded-md border-[#E5E5E0] bg-white pl-9 text-sm text-[#18181B] placeholder:text-[#71717A] focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
            aria-label="Buscar paciente por nome"
          />
        </div>

        <div className="flex items-center justify-between gap-4 sm:justify-end">
          {!loading && !erro && (
            <span className="text-xs tabular-nums text-[#71717A]">
              {pacientes.length}{" "}
              {pacientes.length === 1 ? "registro" : "registros"}
            </span>
          )}

          <div
            className="inline-flex rounded-md border border-[#E5E5E0] bg-white p-0.5 text-xs"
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
                  ? "rounded px-2.5 py-1 font-medium bg-[#F0F2F0] text-[#1E3A34]"
                  : "rounded px-2.5 py-1 text-[#52525B] hover:text-[#18181B]"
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
                  ? "rounded px-2.5 py-1 font-medium bg-[#F0F2F0] text-[#1E3A34]"
                  : "rounded px-2.5 py-1 text-[#52525B] hover:text-[#18181B]"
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
            onClick={recarregarPacientes}
          >
            Tentar novamente
          </Button>
        </div>
      )}

      {/* Superfície da tabela */}
      <div className="overflow-hidden rounded-lg border border-[#E5E5E0] bg-white">
        {loading ? (
          <div className="divide-y divide-[#E5E5E0]" aria-busy="true">
            <div className="grid grid-cols-12 gap-4 bg-[#FAFAF8] px-4 py-2.5 text-xs font-medium text-[#71717A]">
              <div className="col-span-5">Nome</div>
              <div className="col-span-2">Status</div>
              <div className="col-span-3">Contato</div>
              <div className="col-span-2 text-right">Ação</div>
            </div>
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 items-center gap-4 px-4 py-3.5"
              >
                <div className="col-span-5 space-y-1.5">
                  <div className="h-4 w-44 animate-pulse rounded bg-[#F2F2EE]" />
                  <div className="h-3 w-64 animate-pulse rounded bg-[#F7F7F5]" />
                </div>
                <div className="col-span-2">
                  <div className="h-5 w-14 animate-pulse rounded-full bg-[#F2F2EE]" />
                </div>
                <div className="col-span-3">
                  <div className="h-3.5 w-28 animate-pulse rounded bg-[#F2F2EE]" />
                </div>
                <div className="col-span-2 flex justify-end">
                  <div className="h-3.5 w-24 animate-pulse rounded bg-[#F2F2EE]" />
                </div>
              </div>
            ))}
          </div>
        ) : pacientes.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-[#18181B]">
              Nenhum paciente encontrado.
            </p>
            <p className="mt-1 text-sm text-[#71717A]">
              {buscaDebounced
                ? "Nenhum registro corresponde à busca informada."
                : "Cadastre o primeiro paciente para iniciar o acompanhamento clínico."}
            </p>
            {!buscaDebounced && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4 rounded-md border-[#E5E5E0] text-[#18181B] hover:bg-[#FAFAF8]"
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
                <tr className="border-b border-[#E5E5E0] bg-[#FAFAF8] text-xs font-medium text-[#71717A]">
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
              <tbody className="divide-y divide-[#E5E5E0]">
                {pacientes.map((paciente) => (
                  <tr
                    key={paciente.id}
                    className="transition-colors hover:bg-[#FAFAF8]"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/pacientes/${paciente.id}`}
                        className="block font-medium text-[#18181B] hover:text-[#1E3A34]"
                      >
                        {paciente.nome_completo}
                      </Link>
                      {paciente.queixa_principal && (
                        <p className="mt-0.5 max-w-md truncate text-xs text-[#71717A]">
                          {paciente.queixa_principal}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={
                          paciente.ativo
                            ? "inline-flex items-center rounded-full bg-[#F0F2F0] px-2 py-0.5 text-xs font-medium text-[#1E3A34]"
                            : "inline-flex items-center rounded-full bg-[#F2F2EE] px-2 py-0.5 text-xs font-medium text-[#71717A]"
                        }
                      >
                        {paciente.ativo ? "Ativo" : "Inativo"}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs tabular-nums text-[#52525B]">
                      {paciente.telefone || "—"}
                    </td>
                    <td className="hidden px-4 py-3 whitespace-nowrap text-xs tabular-nums text-[#71717A] md:table-cell">
                      {formatarDataCurta(paciente.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Link
                        href={`/pacientes/${paciente.id}`}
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
      </div>

      {/* Modal Novo Paciente */}
      {modalAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/30 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-novo-paciente"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#E5E5E0] bg-white">
            <div className="flex items-start justify-between gap-4 border-b border-[#E5E5E0] px-5 py-4">
              <div>
                <h2
                  id="titulo-novo-paciente"
                  className="font-serif text-lg font-semibold text-[#18181B]"
                >
                  Novo paciente
                </h2>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  Queixa principal e objetivos terapêuticos são armazenados com
                  criptografia.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalAberto(false)}
                className="rounded-md p-1 text-[#71717A] transition-colors hover:bg-[#F7F7F5] hover:text-[#18181B]"
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleCriarPaciente} className="space-y-4 p-5">
              {erroForm && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-[#B42318]/25 bg-[#FEF3F2] px-3 py-2 text-sm text-[#B42318]"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{erroForm}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="nome_completo"
                  className="text-xs font-medium text-[#52525B]"
                >
                  Nome completo *
                </label>
                <Input
                  id="nome_completo"
                  placeholder="Ex.: Ana Carolina Silva"
                  value={nomeCompleto}
                  onChange={(e) => setNomeCompleto(e.target.value)}
                  disabled={salvando}
                  className="rounded-md border-[#E5E5E0] bg-white focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="telefone"
                  className="text-xs font-medium text-[#52525B]"
                >
                  Telefone
                </label>
                <Input
                  id="telefone"
                  placeholder="Ex.: (61) 99999-0000"
                  value={telefone}
                  onChange={(e) => setTelefone(e.target.value)}
                  disabled={salvando}
                  className="rounded-md border-[#E5E5E0] bg-white focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="queixa_principal"
                  className="text-xs font-medium text-[#52525B]"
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
                  className="rounded-md border-[#E5E5E0] bg-white focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="objetivos_terapeuticos"
                  className="text-xs font-medium text-[#52525B]"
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
                  className="rounded-md border-[#E5E5E0] bg-white focus-visible:border-[#1E3A34] focus-visible:ring-[#1E3A34]/20"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E5E5E0] pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalAberto(false)}
                  disabled={salvando}
                  className="rounded-md border-[#E5E5E0] bg-white text-[#52525B] hover:bg-[#FAFAF8] hover:text-[#18181B]"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={salvando}
                  className="rounded-md bg-[#1E3A34] text-white hover:bg-[#162B26]"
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
