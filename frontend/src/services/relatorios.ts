import { api } from "@/lib/api";
import type { RelatorioResumo } from "@/types/api";

export interface ObterResumoRelatorioParams {
  data_inicio?: string;
  data_fim?: string;
}

export const relatoriosService = {
  obterResumoRelatorio(
    params: ObterResumoRelatorioParams = {}
  ): Promise<RelatorioResumo> {
    const query = new URLSearchParams();
    if (params.data_inicio) {
      query.set("data_inicio", params.data_inicio);
    }
    if (params.data_fim) {
      query.set("data_fim", params.data_fim);
    }

    const qs = query.toString();
    return api.get<RelatorioResumo>(`/relatorios/resumo${qs ? `?${qs}` : ""}`);
  },
};
