export interface Usuario {
  id: string;
  nome: string;
  email: string;
  crp: string | null;
  area_atuacao: string | null;
  ativo: boolean;
  created_at: string;
}

export interface UsuarioCreate {
  nome: string;
  email: string;
  senha: string;
  crp?: string | null;
  area_atuacao?: string | null;
}

export interface UsuarioUpdate {
  nome?: string;
  crp?: string | null;
  area_atuacao?: string | null;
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
  data_nascimento: string | null;
  documento_identificacao: string | null;
  responsavel_legal: string | null;
  queixa_principal: string | null;
  objetivos_terapeuticos: string | null;
  registro_encerramento: string | null;
  ativo: boolean;
  created_at: string;
  updated_at: string | null;
}

export interface PacienteCreate {
  nome_completo: string;
  telefone?: string | null;
  data_nascimento?: string | null;
  documento_identificacao?: string | null;
  responsavel_legal?: string | null;
  queixa_principal?: string | null;
  objetivos_terapeuticos?: string | null;
  registro_encerramento?: string | null;
}

export interface PacienteUpdate {
  nome_completo?: string;
  telefone?: string | null;
  data_nascimento?: string | null;
  documento_identificacao?: string | null;
  responsavel_legal?: string | null;
  queixa_principal?: string | null;
  objetivos_terapeuticos?: string | null;
  registro_encerramento?: string | null;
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

export type FormatoDocumento =
  | "SOAP"
  | "DAP"
  | "LIVRE"
  | "FICHA_CLINICA"
  | "INFANTIL_ABA";

export type StatusDocumento =
  | "Processando"
  | "Rascunho"
  | "Erro IA"
  | "Finalizado";

export type StatusRotina = "Sim" | "Não" | "Não informado";

export interface RotinaSessao {
  agua: StatusRotina;
  lanche: StatusRotina;
  banheiro: StatusRotina;
}

export interface Evolucao {
  id: string;
  paciente_id: string;
  agendamento_id: string | null;
  evolucao_retificada_id: string | null;
  anotacoes_brutas: string | null;
  objetivos_sessao?: string | null;
  recursos_utilizados?: string | null;
  rotina_sessao?: RotinaSessao | null;
  rascunho_ia: string | null;
  texto_final: string | null;
  formato_documento: FormatoDocumento;
  status_documento: StatusDocumento;
  modelo_ia: string | null;
  taxa_edicao_ia?: number | null;
  created_at: string;
  finalizado_em: string | null;
}

export interface EvolucaoCreate {
  paciente_id: string;
  agendamento_id?: string | null;
  anotacoes_brutas: string;
  objetivos_sessao?: string | null;
  recursos_utilizados?: string | null;
  rotina_sessao?: RotinaSessao | null;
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

export interface SessaoSemEvolucaoItem {
  agendamento_id: string;
  paciente_id: string;
  paciente_nome: string;
  data_hora_inicio: string;
  data_hora_fim: string;
}

export interface EvolucaoPendenteItem {
  evolucao_id: string;
  paciente_id: string;
  paciente_nome: string;
  status_documento: StatusDocumento;
  formato_documento: FormatoDocumento;
  criado_em: string;
}

export interface PendenciasResumo {
  sessoes_sem_evolucao: SessaoSemEvolucaoItem[];
  evolucoes_pendentes: EvolucaoPendenteItem[];
}

export interface AgendaResumo {
  agendado: number;
  concluido: number;
  cancelado: number;
  falta: number;
  total: number;
  taxa_comparecimento: number | null;
}

export interface UsoIAResumo {
  por_formato: Record<FormatoDocumento, number>;
  total_evolucoes: number;
  total_finalizadas: number;
  media_taxa_edicao_ia: number | null;
}

export interface RelatorioResumo {
  pendencias: PendenciasResumo;
  agenda: AgendaResumo;
  uso_ia: UsoIAResumo;
}
