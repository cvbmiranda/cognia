from datetime import UTC, datetime
from difflib import SequenceMatcher
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from fastapi.responses import Response
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models, schemas, security
from app.database import get_db
from app.dependencies import get_current_user, registrar_auditoria
from app.serializers import serializar_evolucao
from app.services.evolucao_background import processar_evolucao_em_background
from app.services.pdf_service import gerar_pdf_evolucao

router = APIRouter(tags=["Evoluções"])


def calcular_taxa_edicao_ia(rascunho_ia: str | None, texto_final: str) -> float | None:
    """Calcula percentual de edição (0.0 = sem alteração, 100.0 = totalmente reescrito)."""
    if not rascunho_ia or not rascunho_ia.strip():
        return None

    rascunho_norm = rascunho_ia.strip()
    final_norm = texto_final.strip()
    ratio = SequenceMatcher(None, rascunho_norm, final_norm).ratio()
    taxa = round((1.0 - ratio) * 100.0, 2)
    return max(0.0, min(100.0, taxa))


@router.get(
    "/pacientes/{paciente_id}/evolucoes",
    response_model=list[schemas.EvolucaoResponse],
)
def listar_evolucoes_paciente(
    paciente_id: UUID,
    status_documento: str | None = Query(
        None,
        description="Filtra por status (Processando, Rascunho, Finalizado, Erro IA)",
    ),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    # Valida primeiro se o paciente existe e pertence ao usuário logado
    db_paciente = (
        db.query(models.Paciente)
        .filter(
            models.Paciente.id == paciente_id,
            models.Paciente.usuario_id == current_user.id,
        )
        .first()
    )

    if not db_paciente:
        raise HTTPException(
            status_code=404, detail="Paciente não encontrado ou acesso negado."
        )

    query = db.query(models.EvolucaoClinica).filter(
        models.EvolucaoClinica.paciente_id == paciente_id
    )

    if status_documento:
        query = query.filter(
            models.EvolucaoClinica.status_documento == status_documento
        )

    # Mais recentes primeiro para montar o histórico/prontuário cronológico
    evolucoes = (
        query.order_by(models.EvolucaoClinica.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )

    return [serializar_evolucao(e) for e in evolucoes]


@router.post("/evolucoes/", response_model=schemas.EvolucaoResponse)
def criar_evolucao(
    evolucao: schemas.EvolucaoCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    # 1. Busca o paciente garantindo que pertence ao psicólogo logado
    db_paciente = (
        db.query(models.Paciente)
        .filter(
            models.Paciente.id == evolucao.paciente_id,
            models.Paciente.usuario_id == current_user.id,
        )
        .first()
    )

    if not db_paciente:
        raise HTTPException(
            status_code=404, detail="Paciente não encontrado ou acesso negado."
        )

    # Verifica se veio um agendamento_id na requisição (já que o campo é opcional)
    if evolucao.agendamento_id is not None:
        # Garante que o agendamento existe, pertence ao usuário logado e ao mesmo paciente
        db_agendamento = (
            db.query(models.Agendamento)
            .filter(
                models.Agendamento.id == evolucao.agendamento_id,
                models.Agendamento.usuario_id == current_user.id,
                models.Agendamento.paciente_id == evolucao.paciente_id,
            )
            .first()
        )
        if not db_agendamento:
            raise HTTPException(
                status_code=404,
                detail="Agendamento não encontrado ou não pertence a este paciente.",
            )

        # Busca no banco se já existe alguma evolução ligada a esse agendamento
        evolucao_existente = (
            db.query(models.EvolucaoClinica)
            .filter(models.EvolucaoClinica.agendamento_id == evolucao.agendamento_id)
            .first()
        )

        # Se já existir, interrompe o fluxo antes de salvar ou chamar a IA
        if evolucao_existente:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Já existe uma evolução clínica vinculada a este agendamento.",
            )

    # 2. SALVA AS ANOTAÇÕES PRIMEIRO (Prevenção contra falha da IA)
    anotacoes_cripto = security.encrypt_text(evolucao.anotacoes_brutas)
    objetivos_sessao_limpo = (
        evolucao.objetivos_sessao.strip()
        if evolucao.objetivos_sessao and evolucao.objetivos_sessao.strip()
        else None
    )
    recursos_limpo = (
        evolucao.recursos_utilizados.strip()
        if evolucao.recursos_utilizados and evolucao.recursos_utilizados.strip()
        else None
    )
    rotina_dict = (
        evolucao.rotina_sessao.model_dump()
        if evolucao.rotina_sessao is not None
        else None
    )

    nova_evolucao = models.EvolucaoClinica(
        paciente_id=evolucao.paciente_id,
        agendamento_id=evolucao.agendamento_id,
        anotacoes_brutas=anotacoes_cripto,
        objetivos_sessao=security.encrypt_text(objetivos_sessao_limpo),
        recursos_utilizados=security.encrypt_text(recursos_limpo),
        rotina_sessao=rotina_dict,
        rascunho_ia=None,  # Ainda não temos o texto da IA
        formato_documento=evolucao.formato_documento.value,
        status_documento=models.StatusDocumento.PROCESSANDO.value,  # Status temporário
        modelo_ia=None,
    )

    try:
        db.add(nova_evolucao)
        db.commit()
        db.refresh(nova_evolucao)
    except IntegrityError as exc:
        # Desfaz a transação quebrada para não travar a sessão do SQLAlchemy
        db.rollback()

        # Pega o código padrão do erro no PostgreSQL (sqlstate no psycopg v3; pgcode no psycopg2)
        codigo_pg = getattr(exc.orig, "sqlstate", None) or getattr(
            exc.orig, "pgcode", None
        )

        # 23505 é o código oficial do PostgreSQL para UniqueViolation (ex: agendamento_id duplicado)
        if codigo_pg == "23505":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Já existe uma evolução clínica vinculada a este agendamento.",
            )

        # Qualquer outro IntegrityError (NOT NULL, CHECK, FK) é relançado para mostrar a causa real
        raise

    # 3. Registra auditoria e agenda a chamada ao Ollama em segundo plano
    registrar_auditoria(
        db=db,
        usuario_id=str(current_user.id),
        acao="CRIAR_EVOLUCAO",
        tabela_afetada="evolucoes_clinicas",
        registro_id=str(nova_evolucao.id),
    )

    objetivos_claros = security.decrypt_text(db_paciente.objetivos_terapeuticos)
    background_tasks.add_task(
        processar_evolucao_em_background,
        nova_evolucao.id,
        evolucao.anotacoes_brutas,
        evolucao.formato_documento.value,
        objetivos_claros,
        objetivos_sessao=objetivos_sessao_limpo,
        recursos_utilizados=recursos_limpo,
        rotina_sessao=rotina_dict,
    )

    # 4. Devolve imediatamente a evolução criada (em milissegundos, sem travar no Ollama)
    return serializar_evolucao(nova_evolucao)


@router.get("/evolucoes/{evolucao_id}", response_model=schemas.EvolucaoResponse)
def obter_evolucao(
    evolucao_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    db_evolucao = (
        db.query(models.EvolucaoClinica)
        .join(models.Paciente)
        .filter(
            models.EvolucaoClinica.id == evolucao_id,
            models.Paciente.usuario_id == current_user.id,
        )
        .first()
    )

    if not db_evolucao:
        raise HTTPException(
            status_code=404, detail="Evolução não encontrada ou acesso negado."
        )

    if db_evolucao.status_documento != models.StatusDocumento.PROCESSANDO.value:
        registrar_auditoria(
            db=db,
            usuario_id=str(current_user.id),
            acao="VISUALIZAR_EVOLUCAO",
            tabela_afetada="evolucoes_clinicas",
            registro_id=str(db_evolucao.id),
        )

    return serializar_evolucao(db_evolucao)


@router.patch(
    "/evolucoes/{evolucao_id}/finalizar", response_model=schemas.EvolucaoResponse
)
def finalizar_evolucao(
    evolucao_id: str,
    dados: schemas.EvolucaoFinalizar,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    # Faz um JOIN com Paciente para garantir que a evolução pertence a um paciente deste usuário
    db_evolucao = (
        db.query(models.EvolucaoClinica)
        .join(models.Paciente)
        .filter(
            models.EvolucaoClinica.id == evolucao_id,
            models.Paciente.usuario_id == current_user.id,
        )
        .first()
    )

    if not db_evolucao:
        raise HTTPException(
            status_code=404, detail="Evolução não encontrada ou acesso negado."
        )

    if db_evolucao.status_documento == models.StatusDocumento.FINALIZADO.value:
        raise HTTPException(
            status_code=400,
            detail="Esta evolução já foi finalizada e não pode ser alterada.",
        )

    if db_evolucao.status_documento == models.StatusDocumento.PROCESSANDO.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Não é possível finalizar enquanto a evolução está sendo processada pela IA.",
        )

    # Calcula taxa de edição comparando o rascunho da IA (se houver) com o texto final
    rascunho_claro = security.decrypt_text(db_evolucao.rascunho_ia)
    db_evolucao.taxa_edicao_ia = calcular_taxa_edicao_ia(
        rascunho_ia=rascunho_claro,
        texto_final=dados.texto_final,
    )

    # Criptografa a edição final
    texto_final_cripto = security.encrypt_text(dados.texto_final)

    db_evolucao.texto_final = texto_final_cripto
    db_evolucao.status_documento = "Finalizado"
    db_evolucao.finalizado_em = datetime.now(UTC)

    db.commit()
    db.refresh(db_evolucao)

    registrar_auditoria(
        db=db,
        usuario_id=str(current_user.id),
        acao="FINALIZAR_EVOLUCAO",
        tabela_afetada="evolucoes_clinicas",
        registro_id=str(db_evolucao.id),
    )

    # Devolve os textos descriptografados sem alterar o objeto ORM em memória
    return serializar_evolucao(db_evolucao)


@router.post(
    "/evolucoes/{evolucao_id}/reprocessar", response_model=schemas.EvolucaoResponse
)
def reprocessar_evolucao(
    evolucao_id: UUID,
    background_tasks: BackgroundTasks,
    dados: schemas.EvolucaoReprocessar | None = None,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    # Busca a evolução e o paciente em uma única consulta garantindo isolamento por usuário
    resultado = (
        db.query(models.EvolucaoClinica, models.Paciente)
        .join(models.Paciente)
        .filter(
            models.EvolucaoClinica.id == evolucao_id,
            models.Paciente.usuario_id == current_user.id,
        )
        .first()
    )

    if not resultado:
        raise HTTPException(
            status_code=404, detail="Evolução não encontrada ou acesso negado."
        )

    db_evolucao, db_paciente = resultado

    if db_evolucao.status_documento == models.StatusDocumento.FINALIZADO.value:
        raise HTTPException(
            status_code=400,
            detail="Evolução finalizada não pode ser reprocessada. Utilize a retificação.",
        )

    if db_evolucao.status_documento == models.StatusDocumento.PROCESSANDO.value:
        raise HTTPException(
            status_code=409,
            detail="Esta evolução já está sendo processada pela IA.",
        )

    # Permite trocar o formato (ex: SOAP -> DAP) ao tentar novamente, se enviado
    if dados and dados.formato_documento is not None:
        db_evolucao.formato_documento = dados.formato_documento.value

    db_evolucao.status_documento = models.StatusDocumento.PROCESSANDO.value
    db_evolucao.rascunho_ia = None
    db_evolucao.modelo_ia = None
    db.commit()
    db.refresh(db_evolucao)

    anotacoes_claras = security.decrypt_text(db_evolucao.anotacoes_brutas)
    objetivos_claros = security.decrypt_text(db_paciente.objetivos_terapeuticos)
    objetivos_sessao_claros = security.decrypt_text(db_evolucao.objetivos_sessao)
    recursos_claros = security.decrypt_text(db_evolucao.recursos_utilizados)

    background_tasks.add_task(
        processar_evolucao_em_background,
        db_evolucao.id,
        anotacoes_claras,
        db_evolucao.formato_documento,
        objetivos_claros,
        objetivos_sessao=objetivos_sessao_claros,
        recursos_utilizados=recursos_claros,
        rotina_sessao=db_evolucao.rotina_sessao,
    )

    return serializar_evolucao(db_evolucao)


@router.post(
    "/evolucoes/{evolucao_id}/retificar",
    response_model=schemas.EvolucaoResponse,
    status_code=status.HTTP_201_CREATED,
)
def retificar_evolucao(
    evolucao_id: UUID,
    dados: schemas.EvolucaoRetificar,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    # Garante que a evolução original existe e pertence a um paciente do usuário logado
    db_original = (
        db.query(models.EvolucaoClinica)
        .join(models.Paciente)
        .filter(
            models.EvolucaoClinica.id == evolucao_id,
            models.Paciente.usuario_id == current_user.id,
        )
        .first()
    )

    if not db_original:
        raise HTTPException(
            status_code=404, detail="Evolução não encontrada ou acesso negado."
        )

    if db_original.status_documento != models.StatusDocumento.FINALIZADO.value:
        raise HTTPException(
            status_code=400,
            detail="Apenas evoluções finalizadas podem ser retificadas.",
        )

    if not dados.texto_final.strip():
        raise HTTPException(
            status_code=422, detail="O campo texto_final não pode ser vazio."
        )

    motivo_limpo = (
        dados.motivo.strip()
        if dados.motivo and dados.motivo.strip()
        else "Retificação de evolução clínica."
    )

    # Cria um novo registro imutável vinculado ao original (agendamento_id=None evita conflito de UNIQUE)
    retificacao = models.EvolucaoClinica(
        paciente_id=db_original.paciente_id,
        agendamento_id=None,
        evolucao_retificada_id=db_original.id,
        anotacoes_brutas=security.encrypt_text(motivo_limpo),
        rascunho_ia=None,
        texto_final=security.encrypt_text(dados.texto_final),
        formato_documento=db_original.formato_documento,
        status_documento=models.StatusDocumento.FINALIZADO.value,
        modelo_ia=None,
        finalizado_em=datetime.now(UTC),
    )

    db.add(retificacao)
    db.commit()
    db.refresh(retificacao)

    registrar_auditoria(
        db=db,
        usuario_id=str(current_user.id),
        acao="RETIFICAR_EVOLUCAO",
        tabela_afetada="evolucoes_clinicas",
        registro_id=str(retificacao.id),
    )

    return serializar_evolucao(retificacao)


@router.get(
    "/evolucoes/{evolucao_id}/retificacoes",
    response_model=list[schemas.EvolucaoResponse],
)
def listar_retificacoes_evolucao(
    evolucao_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    # Garante que a evolução original existe e pertence a um paciente do usuário logado (evita IDOR)
    db_original = (
        db.query(models.EvolucaoClinica)
        .join(models.Paciente)
        .filter(
            models.EvolucaoClinica.id == evolucao_id,
            models.Paciente.usuario_id == current_user.id,
        )
        .first()
    )

    if not db_original:
        raise HTTPException(
            status_code=404, detail="Evolução não encontrada ou acesso negado."
        )

    retificacoes = (
        db.query(models.EvolucaoClinica)
        .filter(models.EvolucaoClinica.evolucao_retificada_id == evolucao_id)
        .order_by(models.EvolucaoClinica.created_at.asc())
        .all()
    )

    return [serializar_evolucao(r) for r in retificacoes]


@router.get("/evolucoes/{evolucao_id}/pdf")
def exportar_evolucao_pdf(
    evolucao_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    resultado = (
        db.query(models.EvolucaoClinica, models.Paciente)
        .join(models.Paciente)
        .filter(
            models.EvolucaoClinica.id == evolucao_id,
            models.Paciente.usuario_id == current_user.id,
        )
        .first()
    )

    if not resultado:
        raise HTTPException(
            status_code=404, detail="Evolução não encontrada ou acesso negado."
        )

    db_evolucao, db_paciente = resultado

    if db_evolucao.status_documento != models.StatusDocumento.FINALIZADO.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Apenas evoluções finalizadas podem ser exportadas em PDF.",
        )

    retificacoes_db = (
        db.query(models.EvolucaoClinica)
        .filter(models.EvolucaoClinica.evolucao_retificada_id == evolucao_id)
        .order_by(models.EvolucaoClinica.created_at.asc())
        .all()
    )

    retificacoes_payload = [
        {
            "emitido_em": retif.finalizado_em or retif.created_at,
            "motivo": security.decrypt_text(retif.anotacoes_brutas),
            "texto_final": security.decrypt_text(retif.texto_final) or "",
        }
        for retif in retificacoes_db
    ]

    documento_paciente = security.decrypt_text(db_paciente.documento_identificacao)
    pdf_bytes = gerar_pdf_evolucao(
        evolucao_id=db_evolucao.id,
        profissional_nome=current_user.nome,
        profissional_crp=current_user.crp,
        profissional_area_atuacao=current_user.area_atuacao,
        paciente_nome=db_paciente.nome_completo,
        paciente_data_nascimento=db_paciente.data_nascimento,
        paciente_documento=documento_paciente,
        paciente_responsavel_legal=db_paciente.responsavel_legal,
        formato_documento=db_evolucao.formato_documento,
        criado_em=db_evolucao.created_at,
        finalizado_em=db_evolucao.finalizado_em,
        texto_final=security.decrypt_text(db_evolucao.texto_final) or "",
        retificacoes=retificacoes_payload,
    )

    registrar_auditoria(
        db=db,
        usuario_id=str(current_user.id),
        acao="EXPORTAR_EVOLUCAO_PDF",
        tabela_afetada="evolucoes_clinicas",
        registro_id=str(db_evolucao.id),
    )

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="evolucao-{evolucao_id}.pdf"'
        },
    )


@router.delete("/evolucoes/{evolucao_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir_evolucao_rascunho(
    evolucao_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    db_evolucao = (
        db.query(models.EvolucaoClinica)
        .join(models.Paciente)
        .filter(
            models.EvolucaoClinica.id == evolucao_id,
            models.Paciente.usuario_id == current_user.id,
        )
        .first()
    )

    if not db_evolucao:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Evolução não encontrada ou acesso negado.",
        )

    if db_evolucao.status_documento == models.StatusDocumento.FINALIZADO.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Evoluções finalizadas são documentos imutáveis e não podem ser excluídas.",
        )

    if db_evolucao.status_documento == models.StatusDocumento.PROCESSANDO.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Aguarde o término do processamento da IA antes de excluir este rascunho.",
        )

    paciente_id_str = str(db_evolucao.paciente_id)
    evolucao_id_str = str(db_evolucao.id)

    db.delete(db_evolucao)
    db.commit()

    registrar_auditoria(
        db=db,
        usuario_id=str(current_user.id),
        acao="EXCLUIR_EVOLUCAO_RASCUNHO",
        tabela_afetada="evolucoes_clinicas",
        registro_id=evolucao_id_str,
        detalhes=f"paciente_id={paciente_id_str}",
    )

    return Response(status_code=status.HTTP_204_NO_CONTENT)
