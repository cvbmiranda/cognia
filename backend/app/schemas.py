from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    field_validator,
    model_validator,
)

from .models import FormatoDocumento, StatusAgendamento


# --- USUÁRIOS ---
class UsuarioBase(BaseModel):
    nome: str
    email: EmailStr
    crp: str | None = Field(default=None, max_length=40)
    area_atuacao: str | None = Field(default=None, max_length=120)


class UsuarioCreate(UsuarioBase):
    senha: str = Field(
        ..., min_length=6
    )  # Apenas para a criação, nunca retornamos isto


class UsuarioUpdate(BaseModel):
    nome: str | None = None
    crp: str | None = Field(default=None, max_length=40)
    area_atuacao: str | None = Field(default=None, max_length=120)


class UsuarioResponse(UsuarioBase):
    id: UUID
    ativo: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class EsqueciSenhaRequest(BaseModel):
    email: EmailStr


class RedefinirSenhaRequest(BaseModel):
    token: str
    nova_senha: str = Field(..., min_length=6)


class AlterarSenhaRequest(BaseModel):
    senha_atual: str
    nova_senha: str = Field(..., min_length=6)


# --- PACIENTES ---
class PacienteBase(BaseModel):
    nome_completo: str
    telefone: str | None = None
    data_nascimento: date | None = None
    documento_identificacao: str | None = None
    responsavel_legal: str | None = Field(default=None, max_length=255)
    queixa_principal: str | None = None
    objetivos_terapeuticos: str | None = None
    registro_encerramento: str | None = None


class PacienteCreate(PacienteBase):
    pass


class PacienteResponse(PacienteBase):
    id: UUID
    usuario_id: UUID
    ativo: bool
    created_at: datetime
    updated_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class PacienteUpdate(BaseModel):
    nome_completo: str | None = None
    telefone: str | None = None
    data_nascimento: date | None = None
    documento_identificacao: str | None = None
    responsavel_legal: str | None = Field(default=None, max_length=255)
    queixa_principal: str | None = None
    objetivos_terapeuticos: str | None = None
    registro_encerramento: str | None = None
    ativo: bool | None = None


# --- AGENDAMENTOS ---


class AgendamentoBase(BaseModel):
    paciente_id: UUID
    data_hora_inicio: datetime
    data_hora_fim: datetime
    status: StatusAgendamento = StatusAgendamento.AGENDADO
    observacoes: str | None = None


class AgendamentoCreate(AgendamentoBase):
    @model_validator(mode="after")
    def validar_intervalo_horario(self) -> "AgendamentoCreate":
        if self.data_hora_fim <= self.data_hora_inicio:
            raise ValueError("data_hora_fim deve ser posterior a data_hora_inicio.")
        return self


class AgendamentoResponse(AgendamentoBase):
    id: UUID
    usuario_id: UUID

    model_config = ConfigDict(from_attributes=True)


class AgendamentoUpdate(BaseModel):
    data_hora_inicio: datetime | None = None
    data_hora_fim: datetime | None = None
    status: StatusAgendamento | None = None
    observacoes: str | None = None

    @model_validator(mode="after")
    def validar_intervalo_horario(self) -> "AgendamentoUpdate":
        if (
            self.data_hora_inicio is not None
            and self.data_hora_fim is not None
            and self.data_hora_fim <= self.data_hora_inicio
        ):
            raise ValueError("data_hora_fim deve ser posterior a data_hora_inicio.")
        return self


# --- EVOLUÇÕES CLÍNICAS ---
StatusRotina = Literal["Sim", "Não", "Não informado"]


class RotinaSessao(BaseModel):
    agua: StatusRotina = "Não informado"
    lanche: StatusRotina = "Não informado"
    banheiro: StatusRotina = "Não informado"


class EvolucaoCreate(BaseModel):
    paciente_id: UUID
    agendamento_id: UUID | None = None
    anotacoes_brutas: str
    objetivos_sessao: str | None = None
    recursos_utilizados: str | None = None
    rotina_sessao: RotinaSessao | None = None
    formato_documento: FormatoDocumento = FormatoDocumento.LIVRE


class EvolucaoResponse(BaseModel):
    id: UUID
    paciente_id: UUID
    agendamento_id: UUID | None
    evolucao_retificada_id: UUID | None = None

    # Textos que a API vai devolver descriptografados
    anotacoes_brutas: str | None
    objetivos_sessao: str | None = None
    recursos_utilizados: str | None = None
    rotina_sessao: dict[str, str] | None = None
    rascunho_ia: str | None
    texto_final: str | None

    formato_documento: str
    status_documento: str
    modelo_ia: str | None
    taxa_edicao_ia: float | None = None

    created_at: datetime
    finalizado_em: datetime | None

    model_config = ConfigDict(from_attributes=True)


class EvolucaoFinalizar(BaseModel):
    texto_final: str

    @field_validator("texto_final")
    @classmethod
    def validar_texto_final_nao_vazio(cls, value: str) -> str:
        if not value or not value.strip():
            raise ValueError("O campo texto_final não pode ser vazio.")
        return value


class EvolucaoReprocessar(BaseModel):
    formato_documento: FormatoDocumento | None = None


class EvolucaoRetificar(BaseModel):
    texto_final: str
    motivo: str | None = None


# --- RELATÓRIOS E PENDÊNCIAS ---
class SessaoSemEvolucaoItem(BaseModel):
    agendamento_id: UUID
    paciente_id: UUID
    paciente_nome: str
    data_hora_inicio: datetime
    data_hora_fim: datetime


class EvolucaoPendenteItem(BaseModel):
    evolucao_id: UUID
    paciente_id: UUID
    paciente_nome: str
    status_documento: str
    formato_documento: str
    criado_em: datetime


class PendenciasResumo(BaseModel):
    sessoes_sem_evolucao: list[SessaoSemEvolucaoItem]
    evolucoes_pendentes: list[EvolucaoPendenteItem]


class AgendaResumo(BaseModel):
    agendado: int
    concluido: int
    cancelado: int
    falta: int
    total: int
    taxa_comparecimento: float | None = None


class UsoIAResumo(BaseModel):
    por_formato: dict[str, int]
    total_evolucoes: int
    total_finalizadas: int
    media_taxa_edicao_ia: float | None = None


class RelatorioResumoResponse(BaseModel):
    pendencias: PendenciasResumo
    agenda: AgendaResumo
    uso_ia: UsoIAResumo
