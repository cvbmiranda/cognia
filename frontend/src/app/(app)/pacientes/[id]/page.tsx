"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  FileText,
  Loader2,
  Pencil,
  Phone,
  Power,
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
import type { Paciente, PacienteUpdate } from "@/types/api";

function formatarData(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(iso));
}

function PacienteDetalheContent() {
  const params = useParams<{ id: string }>();
  const pacienteId = params.id;

  const [paciente, setPaciente] = useState<Paciente | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [alternandoStatus, setAlternandoStatus] = useState(false);

  // Modal Editar Paciente
  const [modalEditarAberto, setModalEditarAberto] = useState(false);
  const [nomeCompleto, setNomeCompleto] = useState("");
  const [telefone, setTelefone] = useState("");
  const [queixaPrincipal, setQueixaPrincipal] = useState("");
  const [objetivosTerapeuticos, setObjetivosTerapeuticos] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    pacientesService
      .obterPaciente(pacienteId)
      .then((dados) => {
        if (!ativo) return;
        setPaciente(dados);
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
    setQueixaPrincipal(paciente.queixa_principal ?? "");
    setObjetivosTerapeuticos(paciente.objetivos_terapeuticos ?? "");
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
    const novaQueixa = queixaPrincipal.trim() || null;
    const novosObjetivos = objetivosTerapeuticos.trim() || null;

    if (novoNome !== paciente.nome_completo) {
      payload.nome_completo = novoNome;
    }
    if (novoTelefone !== (paciente.telefone ?? null)) {
      payload.telefone = novoTelefone;
    }
    if (novaQueixa !== (paciente.queixa_principal ?? null)) {
      payload.queixa_principal = novaQueixa;
    }
    if (novosObjetivos !== (paciente.objetivos_terapeuticos ?? null)) {
      payload.objetivos_terapeuticos = novosObjetivos;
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

  if (loading) {
    return (
      <div className="mx-auto flex max-w-5xl items-center justify-center py-20 text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" />
        Carregando prontuário...
      </div>
    );
  }

  if (!paciente) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <Link
          href="/pacientes"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Voltar para Pacientes
        </Link>

        <Card>
          <CardContent className="flex items-center gap-3 py-10 text-sm text-destructive">
            <AlertCircle className="size-5 shrink-0" />
            <span>{erro ?? "Paciente não encontrado."}</span>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link
        href="/pacientes"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Voltar para Pacientes
      </Link>

      {/* Cabeçalho do paciente */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">
              {paciente.nome_completo}
            </h1>
            <span
              className={
                paciente.ativo
                  ? "inline-flex items-center rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"
                  : "inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground"
              }
            >
              {paciente.ativo ? "Ativo" : "Inativo"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="size-3.5" />
              {paciente.telefone || "Telefone não informado"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="size-3.5" />
              Cadastrado em {formatarData(paciente.created_at)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" onClick={abrirModalEditar}>
            <Pencil className="size-4" />
            Editar Paciente
          </Button>
          <Button
            type="button"
            variant={paciente.ativo ? "destructive" : "secondary"}
            onClick={() => void handleAlternarStatus()}
            disabled={alternandoStatus}
          >
            {alternandoStatus ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Power className="size-4" />
            )}
            {paciente.ativo ? "Inativar" : "Reativar"}
          </Button>
        </div>
      </div>

      {erro && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      {/* Dados clínicos */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Queixa principal</CardTitle>
            <CardDescription>
              Informação clínica protegida em repouso.
            </CardDescription>
          </CardHeader>
          <CardContent className="whitespace-pre-wrap text-sm leading-relaxed">
            {paciente.queixa_principal || (
              <span className="text-muted-foreground">
                Nenhuma queixa principal registrada.
              </span>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Objetivos terapêuticos</CardTitle>
            <CardDescription>
              Utilizados como contexto clínico nas evoluções assistidas por IA.
            </CardDescription>
          </CardHeader>
          <CardContent className="whitespace-pre-wrap text-sm leading-relaxed">
            {paciente.objetivos_terapeuticos || (
              <span className="text-muted-foreground">
                Nenhum objetivo terapêutico registrado.
              </span>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Seção reservada para Evoluções Clínicas */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="size-4 text-muted-foreground" />
            Evoluções Clínicas
          </CardTitle>
          <CardDescription>
            Histórico cronológico de sessões, rascunhos da IA, assinaturas e
            retificações.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border border-dashed bg-muted/30 px-6 py-10 text-center text-sm text-muted-foreground">
            O módulo completo de evoluções clínicas deste paciente será
            integrado na próxima etapa.
          </div>
        </CardContent>
      </Card>

      {/* Modal Editar Paciente */}
      {modalEditarAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-editar-paciente"
        >
          <Card className="w-full max-w-lg shadow-lg">
            <CardHeader className="flex flex-row items-start justify-between gap-4 border-b pb-4">
              <div>
                <CardTitle id="titulo-editar-paciente" className="text-lg">
                  Editar Paciente
                </CardTitle>
                <CardDescription>
                  Apenas os campos alterados serão enviados para atualização.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setModalEditarAberto(false)}
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </Button>
            </CardHeader>

            <form onSubmit={handleSalvarEdicao}>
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
                  <label htmlFor="edit_nome" className="text-sm font-medium">
                    Nome completo *
                  </label>
                  <Input
                    id="edit_nome"
                    value={nomeCompleto}
                    onChange={(e) => setNomeCompleto(e.target.value)}
                    disabled={salvando}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="edit_telefone" className="text-sm font-medium">
                    Telefone
                  </label>
                  <Input
                    id="edit_telefone"
                    value={telefone}
                    onChange={(e) => setTelefone(e.target.value)}
                    disabled={salvando}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="edit_queixa" className="text-sm font-medium">
                    Queixa principal
                  </label>
                  <Textarea
                    id="edit_queixa"
                    rows={3}
                    value={queixaPrincipal}
                    onChange={(e) => setQueixaPrincipal(e.target.value)}
                    disabled={salvando}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="edit_objetivos"
                    className="text-sm font-medium"
                  >
                    Objetivos terapêuticos
                  </label>
                  <Textarea
                    id="edit_objetivos"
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
                    onClick={() => setModalEditarAberto(false)}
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

export default function PacienteDetalhePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex max-w-5xl items-center justify-center py-20 text-sm text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin" />
          Carregando prontuário...
        </div>
      }
    >
      <PacienteDetalheContent />
    </Suspense>
  );
}
