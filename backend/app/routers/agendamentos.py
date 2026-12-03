import logging
from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models, schemas, security
from app.database import get_db
from app.dependencies import get_current_user, registrar_auditoria
from app.serializers import serializar_agendamento

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/agendamentos", tags=["Agendamentos"])


@router.post("/", response_model=schemas.AgendamentoResponse)
def criar_agendamento(
    agendamento: schemas.AgendamentoCreate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    # Garante que o paciente existe E pertence a quem está logado
    db_paciente = (
        db.query(models.Paciente)
        .filter(
            models.Paciente.id == agendamento.paciente_id,
            models.Paciente.usuario_id == current_user.id,
        )
        .first()
    )

    if not db_paciente:
        raise HTTPException(
            status_code=404, detail="Paciente não encontrado ou acesso negado."
        )

    # Define o dono exclusivamente a partir do JWT e criptografa observações
    dados_agendamento = agendamento.model_dump()
    dados_agendamento["usuario_id"] = current_user.id
    dados_agendamento["status"] = agendamento.status.value
    if "observacoes" in dados_agendamento:
        dados_agendamento["observacoes"] = security.encrypt_text(
            dados_agendamento["observacoes"]
        )

    novo_agendamento = models.Agendamento(**dados_agendamento)
    db.add(novo_agendamento)

    try:
        db.commit()
        db.refresh(novo_agendamento)
        registrar_auditoria(
            db=db,
            usuario_id=str(current_user.id),
            acao="CRIAR_AGENDAMENTO",
            tabela_afetada="agendamentos",
            registro_id=str(novo_agendamento.id),
        )
        return serializar_agendamento(novo_agendamento)
    except IntegrityError as e:
        db.rollback()
        if "chk_horario_conflito" in str(e.orig):
            raise HTTPException(status_code=409, detail="Conflito de horário.")
        logger.exception("Erro de integridade ao criar agendamento")
        raise HTTPException(
            status_code=400,
            detail="Não foi possível criar o agendamento com os dados informados.",
        )


@router.get("/", response_model=list[schemas.AgendamentoResponse])
def listar_agendamentos(
    paciente_id: UUID | None = Query(None),
    status_agendamento: str | None = Query(None, alias="status"),
    data_inicio: datetime | None = Query(None),
    data_fim: datetime | None = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    # Lista apenas a agenda do profissional logado
    query = db.query(models.Agendamento).filter(
        models.Agendamento.usuario_id == current_user.id
    )

    if paciente_id:
        query = query.filter(models.Agendamento.paciente_id == paciente_id)

    if status_agendamento:
        query = query.filter(models.Agendamento.status == status_agendamento)

    # Filtros de período úteis para o calendário semanal/mensal no frontend
    if data_inicio:
        query = query.filter(models.Agendamento.data_hora_inicio >= data_inicio)

    if data_fim:
        query = query.filter(models.Agendamento.data_hora_inicio <= data_fim)

    agendamentos = (
        query.order_by(models.Agendamento.data_hora_inicio.asc())
        .offset(skip)
        .limit(limit)
        .all()
    )

    return [serializar_agendamento(a) for a in agendamentos]


@router.patch("/{agendamento_id}", response_model=schemas.AgendamentoResponse)
def atualizar_agendamento(
    agendamento_id: UUID,
    dados: schemas.AgendamentoUpdate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    # Garante que o agendamento pertence à agenda do usuário logado
    db_agendamento = (
        db.query(models.Agendamento)
        .filter(
            models.Agendamento.id == agendamento_id,
            models.Agendamento.usuario_id == current_user.id,
        )
        .first()
    )

    if not db_agendamento:
        raise HTTPException(
            status_code=404, detail="Agendamento não encontrado ou acesso negado."
        )

    campos = dados.model_dump(exclude_unset=True)

    # Impede enviar null nos campos obrigatórios da tabela agendamentos
    for obrigatorio in ("data_hora_inicio", "data_hora_fim", "status"):
        if obrigatorio in campos and campos[obrigatorio] is None:
            raise HTTPException(
                status_code=422, detail=f"O campo {obrigatorio} não pode ser nulo."
            )

    # Valida a janela de horário combinando o valor novo com o já salvo no banco
    novo_inicio = campos.get("data_hora_inicio", db_agendamento.data_hora_inicio)
    novo_fim = campos.get("data_hora_fim", db_agendamento.data_hora_fim)
    if novo_fim <= novo_inicio:
        raise HTTPException(
            status_code=422,
            detail="data_hora_fim deve ser posterior a data_hora_inicio.",
        )

    # Converte o Enum para a string exata exigida pela CheckConstraint do Postgres
    if "status" in campos:
        campos["status"] = campos["status"].value

    # Criptografa observações se o campo foi enviado na requisição
    if "observacoes" in campos:
        campos["observacoes"] = security.encrypt_text(campos["observacoes"])

    for chave, valor in campos.items():
        setattr(db_agendamento, chave, valor)

    try:
        db.commit()
        db.refresh(db_agendamento)
        registrar_auditoria(
            db=db,
            usuario_id=str(current_user.id),
            acao="ATUALIZAR_AGENDAMENTO",
            tabela_afetada="agendamentos",
            registro_id=str(db_agendamento.id),
        )
        return serializar_agendamento(db_agendamento)
    except IntegrityError as e:
        db.rollback()
        if "chk_horario_conflito" in str(e.orig):
            raise HTTPException(status_code=409, detail="Conflito de horário.")
        logger.exception(
            "Erro de integridade ao atualizar agendamento %s", agendamento_id
        )
        raise HTTPException(
            status_code=400,
            detail="Não foi possível atualizar o agendamento com os dados informados.",
        )
