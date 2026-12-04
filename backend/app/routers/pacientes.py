from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app import models, schemas, security
from app.database import get_db
from app.dependencies import get_current_user, registrar_auditoria
from app.serializers import serializar_paciente

router = APIRouter(prefix="/pacientes", tags=["Pacientes"])


@router.post("/", response_model=schemas.PacienteResponse)
def criar_paciente(
    paciente: schemas.PacienteCreate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    queixa_criptografada = security.encrypt_text(paciente.queixa_principal)
    objetivos_criptografados = security.encrypt_text(paciente.objetivos_terapeuticos)
    documento_criptografado = security.encrypt_text(paciente.documento_identificacao)
    encerramento_criptografado = security.encrypt_text(paciente.registro_encerramento)

    db_paciente = models.Paciente(
        usuario_id=current_user.id,
        nome_completo=paciente.nome_completo,
        telefone=paciente.telefone,
        data_nascimento=paciente.data_nascimento,
        documento_identificacao=documento_criptografado,
        responsavel_legal=paciente.responsavel_legal,
        queixa_principal=queixa_criptografada,
        objetivos_terapeuticos=objetivos_criptografados,
        registro_encerramento=encerramento_criptografado,
    )

    db.add(db_paciente)
    db.commit()
    db.refresh(db_paciente)  # O banco gera o ID do paciente aqui

    # Grava o log de auditoria silenciosamente
    registrar_auditoria(
        db=db,
        usuario_id=str(current_user.id),
        acao="CRIAR_PACIENTE",
        tabela_afetada="pacientes",
        registro_id=str(db_paciente.id),
    )

    return serializar_paciente(db_paciente)


@router.get("/", response_model=list[schemas.PacienteResponse])
def listar_pacientes(
    busca: str | None = Query(None, description="Filtra por parte do nome do paciente"),
    apenas_ativos: bool = Query(True, description="Retorna apenas pacientes ativos"),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    # Isolamento: sempre restringe aos pacientes do psicólogo autenticado
    query = db.query(models.Paciente).filter(
        models.Paciente.usuario_id == current_user.id
    )

    if apenas_ativos:
        query = query.filter(models.Paciente.ativo.is_(True))

    # Busca parcial sem diferenciar maiúsculas/minúsculas (possível porque nome_completo não é cifrado)
    if busca:
        query = query.filter(models.Paciente.nome_completo.ilike(f"%{busca.strip()}%"))

    pacientes = (
        query.order_by(models.Paciente.nome_completo.asc())
        .offset(skip)
        .limit(limit)
        .all()
    )

    return [serializar_paciente(p) for p in pacientes]


@router.get("/{paciente_id}", response_model=schemas.PacienteResponse)
def obter_paciente(
    paciente_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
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

    registrar_auditoria(
        db=db,
        usuario_id=str(current_user.id),
        acao="VISUALIZAR_PACIENTE",
        tabela_afetada="pacientes",
        registro_id=str(db_paciente.id),
    )

    return serializar_paciente(db_paciente)


@router.patch("/{paciente_id}", response_model=schemas.PacienteResponse)
def atualizar_paciente(
    paciente_id: UUID,
    dados: schemas.PacienteUpdate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    # Garante que o paciente existe e pertence ao psicólogo logado (evita IDOR)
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

    # Pega apenas os campos realmente enviados no JSON da requisição
    campos = dados.model_dump(exclude_unset=True)

    # Impede limpar campos obrigatórios (NOT NULL no banco)
    if "nome_completo" in campos and (
        not campos["nome_completo"] or not campos["nome_completo"].strip()
    ):
        raise HTTPException(
            status_code=422, detail="O campo nome_completo não pode ser vazio."
        )

    if "ativo" in campos and campos["ativo"] is None:
        raise HTTPException(status_code=422, detail="O campo ativo não pode ser nulo.")

    # Criptografa apenas os campos sensíveis que vieram na requisição
    for campo_sensivel in (
        "queixa_principal",
        "objetivos_terapeuticos",
        "documento_identificacao",
        "registro_encerramento",
    ):
        if campo_sensivel in campos:
            campos[campo_sensivel] = security.encrypt_text(campos[campo_sensivel])

    for chave, valor in campos.items():
        setattr(db_paciente, chave, valor)

    db.commit()
    db.refresh(db_paciente)

    # Registra na auditoria quem editou ou inativou o paciente
    registrar_auditoria(
        db=db,
        usuario_id=str(current_user.id),
        acao="ATUALIZAR_PACIENTE",
        tabela_afetada="pacientes",
        registro_id=str(db_paciente.id),
    )

    return serializar_paciente(db_paciente)


@router.delete("/{paciente_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir_paciente(
    paciente_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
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
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Paciente não encontrado ou acesso negado.",
        )

    possui_finalizada = (
        db.query(models.EvolucaoClinica.id)
        .filter(
            models.EvolucaoClinica.paciente_id == paciente_id,
            models.EvolucaoClinica.status_documento
            == models.StatusDocumento.FINALIZADO.value,
        )
        .first()
        is not None
    )
    if possui_finalizada:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "Pacientes com evoluções assinadas devem ser mantidos por guarda legal "
                "(CFP / Lei 13.787/2018). Utilize a opção Inativar para arquivar o prontuário."
            ),
        )

    possui_processando = (
        db.query(models.EvolucaoClinica.id)
        .filter(
            models.EvolucaoClinica.paciente_id == paciente_id,
            models.EvolucaoClinica.status_documento
            == models.StatusDocumento.PROCESSANDO.value,
        )
        .first()
        is not None
    )
    if possui_processando:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Aguarde o término do processamento da IA antes de excluir este paciente.",
        )

    # Remove na ordem das Foreign Keys dentro da mesma transação
    db.query(models.EvolucaoClinica).filter(
        models.EvolucaoClinica.paciente_id == paciente_id
    ).delete(synchronize_session=False)
    db.query(models.Agendamento).filter(
        models.Agendamento.paciente_id == paciente_id
    ).delete(synchronize_session=False)
    db.delete(db_paciente)
    db.commit()

    registrar_auditoria(
        db=db,
        usuario_id=str(current_user.id),
        acao="EXCLUIR_PACIENTE",
        tabela_afetada="pacientes",
        registro_id=str(paciente_id),
    )

    return Response(status_code=status.HTTP_204_NO_CONTENT)
