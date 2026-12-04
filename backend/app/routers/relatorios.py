from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy import exists
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import get_db
from app.dependencies import get_current_user

router = APIRouter(prefix="/relatorios", tags=["Relatórios"])


@router.get("/resumo", response_model=schemas.RelatorioResumoResponse)
def obter_resumo_relatorio(
    data_inicio: datetime | None = Query(None),
    data_fim: datetime | None = Query(None),
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    # 1. Agendamentos do usuário no período
    query_agendamentos = db.query(models.Agendamento).filter(
        models.Agendamento.usuario_id == current_user.id
    )
    if data_inicio:
        query_agendamentos = query_agendamentos.filter(
            models.Agendamento.data_hora_inicio >= data_inicio
        )
    if data_fim:
        query_agendamentos = query_agendamentos.filter(
            models.Agendamento.data_hora_inicio <= data_fim
        )

    agendamentos = query_agendamentos.all()
    contagem_status = {
        models.StatusAgendamento.AGENDADO.value: 0,
        models.StatusAgendamento.CONCLUIDO.value: 0,
        models.StatusAgendamento.CANCELADO.value: 0,
        models.StatusAgendamento.FALTA.value: 0,
    }
    for ag in agendamentos:
        if ag.status in contagem_status:
            contagem_status[ag.status] += 1

    concluido = contagem_status[models.StatusAgendamento.CONCLUIDO.value]
    falta = contagem_status[models.StatusAgendamento.FALTA.value]
    base_comparecimento = concluido + falta
    taxa_comparecimento = (
        round((concluido / base_comparecimento) * 100.0, 2)
        if base_comparecimento > 0
        else None
    )

    agenda_resumo = schemas.AgendaResumo(
        agendado=contagem_status[models.StatusAgendamento.AGENDADO.value],
        concluido=concluido,
        cancelado=contagem_status[models.StatusAgendamento.CANCELADO.value],
        falta=falta,
        total=len(agendamentos),
        taxa_comparecimento=taxa_comparecimento,
    )

    # 2. Sessões concluídas sem evolução finalizada vinculada
    evolucao_finalizada_existe = exists().where(
        models.EvolucaoClinica.agendamento_id == models.Agendamento.id,
        models.EvolucaoClinica.status_documento
        == models.StatusDocumento.FINALIZADO.value,
    )

    query_sessoes_pendentes = (
        db.query(models.Agendamento, models.Paciente.nome_completo)
        .join(models.Paciente, models.Agendamento.paciente_id == models.Paciente.id)
        .filter(
            models.Agendamento.usuario_id == current_user.id,
            models.Agendamento.status == models.StatusAgendamento.CONCLUIDO.value,
            ~evolucao_finalizada_existe,
        )
    )
    if data_inicio:
        query_sessoes_pendentes = query_sessoes_pendentes.filter(
            models.Agendamento.data_hora_inicio >= data_inicio
        )
    if data_fim:
        query_sessoes_pendentes = query_sessoes_pendentes.filter(
            models.Agendamento.data_hora_inicio <= data_fim
        )

    sessoes_sem_evolucao = [
        schemas.SessaoSemEvolucaoItem(
            agendamento_id=ag.id,
            paciente_id=ag.paciente_id,
            paciente_nome=paciente_nome,
            data_hora_inicio=ag.data_hora_inicio,
            data_hora_fim=ag.data_hora_fim,
        )
        for ag, paciente_nome in query_sessoes_pendentes.order_by(
            models.Agendamento.data_hora_inicio.desc()
        ).all()
    ]

    # 3. Evoluções do usuário no período (uso de IA + pendências)
    query_evolucoes = (
        db.query(models.EvolucaoClinica, models.Paciente.nome_completo)
        .join(models.Paciente, models.EvolucaoClinica.paciente_id == models.Paciente.id)
        .filter(models.Paciente.usuario_id == current_user.id)
    )
    if data_inicio:
        query_evolucoes = query_evolucoes.filter(
            models.EvolucaoClinica.created_at >= data_inicio
        )
    if data_fim:
        query_evolucoes = query_evolucoes.filter(
            models.EvolucaoClinica.created_at <= data_fim
        )

    registros_evolucoes = query_evolucoes.order_by(
        models.EvolucaoClinica.created_at.desc()
    ).all()

    por_formato = {
        models.FormatoDocumento.SOAP.value: 0,
        models.FormatoDocumento.DAP.value: 0,
        models.FormatoDocumento.LIVRE.value: 0,
        models.FormatoDocumento.FICHA_CLINICA.value: 0,
        models.FormatoDocumento.INFANTIL_ABA.value: 0,
    }
    evolucoes_pendentes: list[schemas.EvolucaoPendenteItem] = []
    total_finalizadas = 0
    taxas_edicao: list[float] = []

    for ev, paciente_nome in registros_evolucoes:
        if ev.formato_documento in por_formato:
            por_formato[ev.formato_documento] += 1

        if ev.status_documento in (
            models.StatusDocumento.RASCUNHO.value,
            models.StatusDocumento.ERRO_IA.value,
        ):
            evolucoes_pendentes.append(
                schemas.EvolucaoPendenteItem(
                    evolucao_id=ev.id,
                    paciente_id=ev.paciente_id,
                    paciente_nome=paciente_nome,
                    status_documento=ev.status_documento,
                    formato_documento=ev.formato_documento,
                    criado_em=ev.created_at,
                )
            )
        elif ev.status_documento == models.StatusDocumento.FINALIZADO.value:
            total_finalizadas += 1
            if ev.taxa_edicao_ia is not None:
                taxas_edicao.append(ev.taxa_edicao_ia)

    media_taxa_edicao_ia = (
        round(sum(taxas_edicao) / len(taxas_edicao), 2) if taxas_edicao else None
    )

    uso_ia_resumo = schemas.UsoIAResumo(
        por_formato=por_formato,
        total_evolucoes=len(registros_evolucoes),
        total_finalizadas=total_finalizadas,
        media_taxa_edicao_ia=media_taxa_edicao_ia,
    )

    return schemas.RelatorioResumoResponse(
        pendencias=schemas.PendenciasResumo(
            sessoes_sem_evolucao=sessoes_sem_evolucao,
            evolucoes_pendentes=evolucoes_pendentes,
        ),
        agenda=agenda_resumo,
        uso_ia=uso_ia_resumo,
    )
