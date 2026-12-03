"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ChevronRight,
  Loader2,
  Phone,
  Plus,
  Search,
  UserPlus,
  Users,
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
import { pacientesService } from "@/services/pacientes";
import type { Paciente } from "@/types/api";

export default function PacientesPage() {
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
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pacientes</h1>
          <p className="text-sm text-muted-foreground">
            Consulte prontuários, cadastre novos pacientes e acompanhe
            evoluções.
          </p>
        </div>

        <Button type="button" size="lg" onClick={abrirModal}>
          <Plus className="size-4" />
          Novo Paciente
        </Button>
      </div>

      {/* Filtros */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Buscar paciente por nome..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="pl-9"
            aria-label="Buscar paciente por nome"
          />
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-muted-foreground select-none">
          <input
            type="checkbox"
            checked={exibirInativos}
            onChange={(e) => setExibirInativos(e.target.checked)}
            className="size-4 rounded border-input accent-primary"
          />
          <span>Exibir pacientes inativos</span>
        </label>
      </div>

      {/* Erro */}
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
            onClick={recarregarPacientes}
          >
            Tentar novamente
          </Button>
        </div>
      )}

      {/* Conteúdo */}
      {loading ? (
        <div className="flex items-center justify-center rounded-xl border bg-card py-16 text-sm text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin" />
          Carregando pacientes...
        </div>
      ) : pacientes.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Users className="size-5" />
            </div>
            <h2 className="text-base font-medium">
              Nenhum paciente encontrado
            </h2>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              {buscaDebounced
                ? "Nenhum paciente corresponde à busca informada."
                : "Cadastre seu primeiro paciente para iniciar os atendimentos."}
            </p>
            {!buscaDebounced && (
              <Button
                type="button"
                variant="outline"
                className="mt-4"
                onClick={abrirModal}
              >
                <UserPlus className="size-4" />
                Cadastrar paciente
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {pacientes.map((paciente) => (
            <Link
              key={paciente.id}
              href={`/pacientes/${paciente.id}`}
              className="group block focus:outline-none"
            >
              <Card className="h-full transition-shadow group-hover:ring-foreground/25 group-focus-visible:ring-2 group-focus-visible:ring-ring">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-base">
                      {paciente.nome_completo}
                    </CardTitle>
                    <span
                      className={
                        paciente.ativo
                          ? "inline-flex shrink-0 items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"
                          : "inline-flex shrink-0 items-center rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground"
                      }
                    >
                      {paciente.ativo ? "Ativo" : "Inativo"}
                    </span>
                  </div>
                  <CardDescription className="flex items-center gap-1.5">
                    <Phone className="size-3.5" />
                    <span>{paciente.telefone || "Telefone não informado"}</span>
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
                  <span className="truncate">
                    {paciente.queixa_principal
                      ? `Queixa: ${paciente.queixa_principal}`
                      : "Sem queixa principal registrada"}
                  </span>
                  <span className="ml-2 inline-flex shrink-0 items-center font-medium text-foreground group-hover:translate-x-0.5 transition-transform">
                    Abrir prontuário
                    <ChevronRight className="ml-0.5 size-3.5" />
                  </span>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}

      {/* Modal Novo Paciente */}
      {modalAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-novo-paciente"
        >
          <Card className="w-full max-w-lg shadow-lg">
            <CardHeader className="flex flex-row items-start justify-between gap-4 border-b pb-4">
              <div>
                <CardTitle id="titulo-novo-paciente" className="text-lg">
                  Novo Paciente
                </CardTitle>
                <CardDescription>
                  Os dados clínicos sensíveis são criptografados automaticamente
                  pelo servidor.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setModalAberto(false)}
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </Button>
            </CardHeader>

            <form onSubmit={handleCriarPaciente}>
              <CardContent className="space-y-4 pt-4">
                {erroForm && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                  >
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <span>{erroForm}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="nome_completo" className="text-sm font-medium">
                    Nome completo *
                  </label>
                  <Input
                    id="nome_completo"
                    placeholder="Ex: Ana Carolina Silva"
                    value={nomeCompleto}
                    onChange={(e) => setNomeCompleto(e.target.value)}
                    disabled={salvando}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="telefone" className="text-sm font-medium">
                    Telefone
                  </label>
                  <Input
                    id="telefone"
                    placeholder="Ex: (61) 99999-0000"
                    value={telefone}
                    onChange={(e) => setTelefone(e.target.value)}
                    disabled={salvando}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="queixa_principal"
                    className="text-sm font-medium"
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
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="objetivos_terapeuticos"
                    className="text-sm font-medium"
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
                  />
                </div>

                <div className="flex justify-end gap-2 border-t pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setModalAberto(false)}
                    disabled={salvando}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={salvando}>
                    {salvando ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Salvando...
                      </>
                    ) : (
                      "Cadastrar"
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
