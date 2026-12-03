from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from .models import FormatoDocumento, StatusAgendamento


# --- USUÁRIOS ---
class UsuarioBase(BaseModel):
    nome: str
    email: EmailStr


class UsuarioCreate(UsuarioBase):
    senha: str  # Apenas para a criação, nunca retornamos isto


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


# --- PACIENTES ---
class PacienteBase(BaseModel):
    nome_completo: str
    telefone: str | None = None
    queixa_principal: str | None = None
    objetivos_terapeuticos: str | None = None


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
    queixa_principal: str | None = None
    objetivos_terapeuticos: str | None = None
    ativo: bool | None = None


# --- AGENDAMENTOS ---


class AgendamentoBase(BaseModel):
    paciente_id: UUID
    data_hora_inicio: datetime
    data_hora_fim: datetime
    status: str = "Agendado"
    observacoes: str | None = None


class AgendamentoCreate(AgendamentoBase):
    pass


class AgendamentoResponse(AgendamentoBase):
    id: UUID
    usuario_id: UUID

    model_config = ConfigDict(from_attributes=True)


class AgendamentoUpdate(BaseModel):
    data_hora_inicio: datetime | None = None
    data_hora_fim: datetime | None = None
    status: StatusAgendamento | None = None
    observacoes: str | None = None


# --- EVOLUÇÕES CLÍNICAS ---
class EvolucaoCreate(BaseModel):
    paciente_id: UUID
    agendamento_id: UUID | None = None
    anotacoes_brutas: str
    formato_documento: str = "LIVRE"  # SOAP, DAP ou LIVRE


class EvolucaoResponse(BaseModel):
    id: UUID
    paciente_id: UUID
    agendamento_id: UUID | None
    evolucao_retificada_id: UUID | None = None

    # Textos que a API vai devolver descriptografados
    anotacoes_brutas: str | None
    rascunho_ia: str | None
    texto_final: str | None

    formato_documento: str
    status_documento: str
    modelo_ia: str | None

    created_at: datetime
    finalizado_em: datetime | None

    model_config = ConfigDict(from_attributes=True)


class EvolucaoFinalizar(BaseModel):
    texto_final: str


class EvolucaoReprocessar(BaseModel):
    formato_documento: FormatoDocumento | None = None


class EvolucaoRetificar(BaseModel):
    texto_final: str
    motivo: str | None = None
