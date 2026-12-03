export interface Usuario {
  id: string;
  nome: string;
  email: string;
  ativo: boolean;
  created_at: string;
}

export interface UsuarioCreate {
  nome: string;
  email: string;
  senha: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
}

export interface Paciente {
  id: string;
  usuario_id: string;
  nome_completo: string;
  telefone: string | null;
  queixa_principal: string | null;
  objetivos_terapeuticos: string | null;
  ativo: boolean;
  created_at: string;
  updated_at: string | null;
}

export interface PacienteCreate {
  nome_completo: string;
  telefone?: string | null;
  queixa_principal?: string | null;
  objetivos_terapeuticos?: string | null;
}

export interface PacienteUpdate {
  nome_completo?: string;
  telefone?: string | null;
  queixa_principal?: string | null;
  objetivos_terapeuticos?: string | null;
  ativo?: boolean;
}

export type StatusAgendamento = "Agendado" | "Concluido" | "Cancelado" | "Falta";

export interface Agendamento {
  id: string;
  paciente_id: string;
  usuario_id: string;
  data_hora_inicio: string;
  data_hora_fim: string;
  status: StatusAgendamento;
  observacoes: string | null;
}

export interface AgendamentoCreate {
  paciente_id: string;
  data_hora_inicio: string;
  data_hora_fim: string;
  status?: StatusAgendamento;
  observacoes?: string | null;
}

export interface AgendamentoUpdate {
  data_hora_inicio?: string;
  data_hora_fim?: string;
  status?: StatusAgendamento;
  observacoes?: string | null;
}

export type FormatoDocumento = "SOAP" | "DAP" | "LIVRE";

export type StatusDocumento =
  | "Processando"
  | "Rascunho"
  | "Erro IA"
  | "Finalizado";

export interface Evolucao {
  id: string;
  paciente_id: string;
  agendamento_id: string | null;
  evolucao_retificada_id: string | null;
  anotacoes_brutas: string | null;
  rascunho_ia: string | null;
  texto_final: string | null;
  formato_documento: FormatoDocumento;
  status_documento: StatusDocumento;
  modelo_ia: string | null;
  created_at: string;
  finalizado_em: string | null;
}

export interface EvolucaoCreate {
  paciente_id: string;
  agendamento_id?: string | null;
  anotacoes_brutas: string;
  formato_documento?: FormatoDocumento;
}

export interface EvolucaoFinalizar {
  texto_final: string;
}

export interface EvolucaoReprocessar {
  formato_documento?: FormatoDocumento | null;
}

export interface EvolucaoRetificar {
  texto_final: string;
  motivo?: string | null;
}
