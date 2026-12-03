import { api } from "@/lib/api";
import type {
  Agendamento,
  AgendamentoCreate,
  AgendamentoUpdate,
  StatusAgendamento,
} from "@/types/api";

export interface ListarAgendamentosParams {
  paciente_id?: string;
  status?: StatusAgendamento | "";
  data_inicio?: string;
  data_fim?: string;
  skip?: number;
  limit?: number;
}

export const agendamentosService = {
  listarAgendamentos(
    params: ListarAgendamentosParams = {}
  ): Promise<Agendamento[]> {
    const query = new URLSearchParams();
    if (params.paciente_id) {
      query.set("paciente_id", params.paciente_id);
    }
    if (params.status) {
      query.set("status", params.status);
    }
    if (params.data_inicio) {
      query.set("data_inicio", params.data_inicio);
    }
    if (params.data_fim) {
      query.set("data_fim", params.data_fim);
    }
    if (params.skip !== undefined) {
      query.set("skip", String(params.skip));
    }
    if (params.limit !== undefined) {
      query.set("limit", String(params.limit));
    }

    const qs = query.toString();
    return api.get<Agendamento[]>(`/agendamentos/${qs ? `?${qs}` : ""}`);
  },

  criarAgendamento(dados: AgendamentoCreate): Promise<Agendamento> {
    return api.post<Agendamento>("/agendamentos/", dados);
  },

  atualizarAgendamento(
    id: string,
    dados: AgendamentoUpdate
  ): Promise<Agendamento> {
    return api.patch<Agendamento>(`/agendamentos/${id}`, dados);
  },
};
