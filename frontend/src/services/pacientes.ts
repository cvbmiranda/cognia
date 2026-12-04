import { api } from "@/lib/api";
import type {
  Paciente,
  PacienteCreate,
  PacienteUpdate,
} from "@/types/api";

export interface ListarPacientesParams {
  busca?: string;
  apenas_ativos?: boolean;
  skip?: number;
  limit?: number;
}

export const pacientesService = {
  listarPacientes(params: ListarPacientesParams = {}): Promise<Paciente[]> {
    const query = new URLSearchParams();
    if (params.busca && params.busca.trim()) {
      query.set("busca", params.busca.trim());
    }
    if (params.apenas_ativos !== undefined) {
      query.set("apenas_ativos", String(params.apenas_ativos));
    }
    if (params.skip !== undefined) {
      query.set("skip", String(params.skip));
    }
    if (params.limit !== undefined) {
      query.set("limit", String(params.limit));
    }

    const qs = query.toString();
    return api.get<Paciente[]>(`/pacientes/${qs ? `?${qs}` : ""}`);
  },

  obterPaciente(id: string): Promise<Paciente> {
    return api.get<Paciente>(`/pacientes/${id}`);
  },

  criarPaciente(dados: PacienteCreate): Promise<Paciente> {
    return api.post<Paciente>("/pacientes/", dados);
  },

  atualizarPaciente(id: string, dados: PacienteUpdate): Promise<Paciente> {
    return api.patch<Paciente>(`/pacientes/${id}`, dados);
  },

  excluirPaciente(id: string): Promise<void> {
    return api.delete<void>(`/pacientes/${id}`);
  },
};
