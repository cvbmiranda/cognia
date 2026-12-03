import { api } from "@/lib/api";
import type {
  Evolucao,
  EvolucaoCreate,
  EvolucaoFinalizar,
  EvolucaoReprocessar,
  EvolucaoRetificar,
} from "@/types/api";

export const evolucaoService = {
  criarEvolucao(dados: EvolucaoCreate): Promise<Evolucao> {
    return api.post<Evolucao>("/evolucoes/", dados);
  },

  obterEvolucao(id: string): Promise<Evolucao> {
    return api.get<Evolucao>(`/evolucoes/${id}`);
  },

  finalizarEvolucao(id: string, textoFinal: string): Promise<Evolucao> {
    const payload: EvolucaoFinalizar = { texto_final: textoFinal };
    return api.patch<Evolucao>(`/evolucoes/${id}/finalizar`, payload);
  },

  reprocessarEvolucao(
    id: string,
    dados?: EvolucaoReprocessar
  ): Promise<Evolucao> {
    return api.post<Evolucao>(`/evolucoes/${id}/reprocessar`, dados);
  },

  retificarEvolucao(id: string, dados: EvolucaoRetificar): Promise<Evolucao> {
    return api.post<Evolucao>(`/evolucoes/${id}/retificar`, dados);
  },
};
