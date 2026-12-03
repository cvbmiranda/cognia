import { api } from "@/lib/api";
import type {
  Evolucao,
  EvolucaoCreate,
  EvolucaoFinalizar,
  EvolucaoReprocessar,
  EvolucaoRetificar,
  FormatoDocumento,
  StatusDocumento,
} from "@/types/api";

export interface ListarEvolucoesPacienteParams {
  status_documento?: StatusDocumento | "";
  skip?: number;
  limit?: number;
}

export const evolucaoService = {
  listarEvolucoesPaciente(
    pacienteId: string,
    params: ListarEvolucoesPacienteParams = {}
  ): Promise<Evolucao[]> {
    const query = new URLSearchParams();
    if (params.status_documento) {
      query.set("status_documento", params.status_documento);
    }
    if (params.skip !== undefined) {
      query.set("skip", String(params.skip));
    }
    if (params.limit !== undefined) {
      query.set("limit", String(params.limit));
    }

    const qs = query.toString();
    return api.get<Evolucao[]>(
      `/pacientes/${pacienteId}/evolucoes${qs ? `?${qs}` : ""}`
    );
  },

  obterEvolucao(evolucaoId: string): Promise<Evolucao> {
    return api.get<Evolucao>(`/evolucoes/${evolucaoId}`);
  },

  criarEvolucao(dados: EvolucaoCreate): Promise<Evolucao> {
    return api.post<Evolucao>("/evolucoes/", dados);
  },

  finalizarEvolucao(evolucaoId: string, textoFinal: string): Promise<Evolucao> {
    const payload: EvolucaoFinalizar = { texto_final: textoFinal };
    return api.patch<Evolucao>(`/evolucoes/${evolucaoId}/finalizar`, payload);
  },

  reprocessarEvolucao(
    evolucaoId: string,
    formatoDocumento?: FormatoDocumento
  ): Promise<Evolucao> {
    const payload: EvolucaoReprocessar | undefined = formatoDocumento
      ? { formato_documento: formatoDocumento }
      : undefined;
    return api.post<Evolucao>(`/evolucoes/${evolucaoId}/reprocessar`, payload);
  },

  retificarEvolucao(
    evolucaoId: string,
    dados: EvolucaoRetificar
  ): Promise<Evolucao> {
    return api.post<Evolucao>(`/evolucoes/${evolucaoId}/retificar`, dados);
  },

  listarRetificacoes(evolucaoId: string): Promise<Evolucao[]> {
    return api.get<Evolucao[]>(`/evolucoes/${evolucaoId}/retificacoes`);
  },
};
