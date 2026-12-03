import logging
import os
from datetime import UTC, datetime
from uuid import UUID

from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.ai.service import processar_evolucao_clinica
from app.audit import registrar_auditoria
from app.deps import get_current_user
from app.security import create_access_token, get_password_hash, verify_password

from . import database, models, schemas, security
from .database import SessionLocal, get_db

logger = logging.getLogger(__name__)
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:3b")

app = FastAPI(title="CognIA API - Gestão Clínica")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

database.test_connection()


def _serializar_paciente(db_paciente: models.Paciente) -> dict:
    # Centraliza a descriptografia dos campos clínicos do paciente
    return {
        "id": db_paciente.id,
        "usuario_id": db_paciente.usuario_id,
        "nome_completo": db_paciente.nome_completo,
        "telefone": db_paciente.telefone,
        "queixa_principal": security.decrypt_text(db_paciente.queixa_principal),
        "objetivos_terapeuticos": security.decrypt_text(
            db_paciente.objetivos_terapeuticos
        ),
        "ativo": db_paciente.ativo,
        "created_at": db_paciente.created_at,
        "updated_at": db_paciente.updated_at,
    }


def _serializar_evolucao(db_evolucao: models.EvolucaoClinica) -> dict:
    # Centraliza a descriptografia dos textos da evolução clínica
    return {
        "id": db_evolucao.id,
        "paciente_id": db_evolucao.paciente_id,
        "agendamento_id": db_evolucao.agendamento_id,
        "evolucao_retificada_id": db_evolucao.evolucao_retificada_id,
        "anotacoes_brutas": security.decrypt_text(db_evolucao.anotacoes_brutas),
        "rascunho_ia": security.decrypt_text(db_evolucao.rascunho_ia),
        "texto_final": security.decrypt_text(db_evolucao.texto_final),
        "formato_documento": db_evolucao.formato_documento,
        "status_documento": db_evolucao.status_documento,
        "modelo_ia": db_evolucao.modelo_ia,
        "created_at": db_evolucao.created_at,
        "finalizado_em": db_evolucao.finalizado_em,
    }


@app.get("/")
def read_root():
    return {"mensagem": "API CognIA operacional."}


# ==========================================
# ROTAS DE AUTENTICAÇÃO
# ==========================================


@app.post("/usuarios/", response_model=schemas.UsuarioResponse, status_code=201)
def criar_usuario(usuario: schemas.UsuarioCreate, db: Session = Depends(get_db)):
    # Verifica se o email já existe para evitar erro 500
    if db.query(models.Usuario).filter(models.Usuario.email == usuario.email).first():
        raise HTTPException(status_code=400, detail="E-mail já cadastrado.")

    novo_usuario = models.Usuario(
        nome=usuario.nome,
        email=usuario.email,
        senha_hash=get_password_hash(usuario.senha),
    )
    db.add(novo_usuario)
    db.commit()
    db.refresh(novo_usuario)
    return novo_usuario


@app.post("/login")
def login(
    form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)
):
    user = (
        db.query(models.Usuario)
        .filter(models.Usuario.email == form_data.username)
        .first()
    )

    if not user or not verify_password(form_data.password, user.senha_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-mail ou senha incorretos",
            headers={"WWW-Authenticate": "Bearer"},
        )

    access_token = create_access_token(data={"sub": str(user.id)})
    return {"access_token": access_token, "token_type": "bearer"}


# ==========================================
# ROTAS CLÍNICAS (PROTEGIDAS)
# ==========================================


@app.post("/pacientes/", response_model=schemas.PacienteResponse)
def criar_paciente(
    paciente: schemas.PacienteCreate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    queixa_criptografada = security.encrypt_text(paciente.queixa_principal)
    objetivos_criptografados = security.encrypt_text(paciente.objetivos_terapeuticos)

    db_paciente = models.Paciente(
        usuario_id=current_user.id,
        nome_completo=paciente.nome_completo,
        telefone=paciente.telefone,
        queixa_principal=queixa_criptografada,
        objetivos_terapeuticos=objetivos_criptografados,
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

    return _serializar_paciente(db_paciente)


@app.get(
    "/pacientes/",
    response_model=list[schemas.PacienteResponse],
    tags=["Pacientes"],
)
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

    return [_serializar_paciente(p) for p in pacientes]


@app.get(
    "/pacientes/{paciente_id}",
    response_model=schemas.PacienteResponse,
    tags=["Pacientes"],
)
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

    return _serializar_paciente(db_paciente)


@app.patch(
    "/pacientes/{paciente_id}",
    response_model=schemas.PacienteResponse,
    tags=["Pacientes"],
)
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

    # Criptografa apenas os campos clínicos que vieram na requisição
    for campo_sensivel in ("queixa_principal", "objetivos_terapeuticos"):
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

    return _serializar_paciente(db_paciente)


@app.get(
    "/pacientes/{paciente_id}/evolucoes",
    response_model=list[schemas.EvolucaoResponse],
    tags=["Evoluções"],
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

    return [_serializar_evolucao(e) for e in evolucoes]


@app.post(
    "/agendamentos/", response_model=schemas.AgendamentoResponse, tags=["Agendamentos"]
)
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

    # Sobrescreve o usuario_id do JSON com o dono real
    dados_agendamento = agendamento.model_dump()
    dados_agendamento["usuario_id"] = current_user.id

    novo_agendamento = models.Agendamento(**dados_agendamento)
    db.add(novo_agendamento)

    try:
        db.commit()
        db.refresh(novo_agendamento)
        return novo_agendamento
    except IntegrityError as e:
        db.rollback()
        if "chk_horario_conflito" in str(e.orig):
            raise HTTPException(status_code=409, detail="Conflito de horário.")
        raise HTTPException(status_code=400, detail=f"Erro no banco: {e.orig!s}")


@app.get(
    "/agendamentos/",
    response_model=list[schemas.AgendamentoResponse],
    tags=["Agendamentos"],
)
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

    return (
        query.order_by(models.Agendamento.data_hora_inicio.asc())
        .offset(skip)
        .limit(limit)
        .all()
    )


@app.patch(
    "/agendamentos/{agendamento_id}",
    response_model=schemas.AgendamentoResponse,
    tags=["Agendamentos"],
)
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

    for chave, valor in campos.items():
        setattr(db_agendamento, chave, valor)

    try:
        db.commit()
        db.refresh(db_agendamento)
        return db_agendamento
    except IntegrityError as e:
        db.rollback()
        if "chk_horario_conflito" in str(e.orig):
            raise HTTPException(status_code=409, detail="Conflito de horário.")
        raise HTTPException(status_code=400, detail=f"Erro no banco: {e.orig!s}")


def processar_evolucao_em_background(
    evolucao_id: UUID,
    anotacoes_brutas: str,
    formato_documento: str,
    objetivos_terapeuticos: str | None = None,
    session_factory=None,  # Permite trocar a fábrica de sessão nos testes
) -> None:
    # Abre uma sessão nova e independente só para esta execução em segundo plano
    factory = session_factory or SessionLocal
    db = factory()
    try:
        # Busca a evolução que acabou de ser salva com status "Processando"
        evolucao = (
            db.query(models.EvolucaoClinica)
            .filter(models.EvolucaoClinica.id == evolucao_id)
            .first()
        )
        if not evolucao:
            return

        # Chama o Ollama fora da requisição HTTP
        rascunho = processar_evolucao_clinica(
            anotacoes_brutas=anotacoes_brutas,
            formato=formato_documento,
            objetivos_terapeuticos=objetivos_terapeuticos,
            modelo=OLLAMA_MODEL,
        )

        # Criptografa o rascunho antes de gravar
        evolucao.rascunho_ia = security.encrypt_text(rascunho)
        evolucao.status_documento = "Rascunho"
        evolucao.modelo_ia = OLLAMA_MODEL
        db.commit()
    except Exception:
        # Registra a exceção completa com traceback nos logs do servidor para depuração
        logger.exception("Falha ao processar evolução %s com o Ollama", evolucao_id)
        # Se o Ollama der timeout ou erro, garante rollback e marca como "Erro IA"
        db.rollback()
        evolucao = (
            db.query(models.EvolucaoClinica)
            .filter(models.EvolucaoClinica.id == evolucao_id)
            .first()
        )
        if evolucao:
            evolucao.status_documento = "Erro IA"
            db.commit()
    finally:
        # Fecha a sessão independente para não vazar conexões no pool do Postgres
        db.close()


@app.post("/evolucoes/", response_model=schemas.EvolucaoResponse, tags=["Evoluções"])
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

    nova_evolucao = models.EvolucaoClinica(
        paciente_id=evolucao.paciente_id,
        agendamento_id=evolucao.agendamento_id,
        anotacoes_brutas=anotacoes_cripto,
        rascunho_ia=None,  # Ainda não temos o texto da IA
        formato_documento=evolucao.formato_documento.upper(),
        status_documento="Processando",  # Status temporário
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

    # 3. Agenda a chamada ao Ollama para rodar em segundo plano depois que a resposta sair
    objetivos_claros = security.decrypt_text(db_paciente.objetivos_terapeuticos)
    background_tasks.add_task(
        processar_evolucao_em_background,
        nova_evolucao.id,
        evolucao.anotacoes_brutas,
        evolucao.formato_documento,
        objetivos_claros,
    )

    # 4. Devolve imediatamente a evolução criada (em milissegundos, sem travar no Ollama)
    return _serializar_evolucao(nova_evolucao)


@app.get(
    "/evolucoes/{evolucao_id}",
    response_model=schemas.EvolucaoResponse,
    tags=["Evoluções"],
)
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

    return _serializar_evolucao(db_evolucao)


@app.patch(
    "/evolucoes/{evolucao_id}/finalizar",
    response_model=schemas.EvolucaoResponse,
    tags=["Evoluções"],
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

    if db_evolucao.status_documento == "Finalizado":
        raise HTTPException(
            status_code=400,
            detail="Esta evolução já foi finalizada e não pode ser alterada.",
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
    return _serializar_evolucao(db_evolucao)


@app.post(
    "/evolucoes/{evolucao_id}/reprocessar",
    response_model=schemas.EvolucaoResponse,
    tags=["Evoluções"],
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

    background_tasks.add_task(
        processar_evolucao_em_background,
        db_evolucao.id,
        anotacoes_claras,
        db_evolucao.formato_documento,
        objetivos_claros,
    )

    return _serializar_evolucao(db_evolucao)


@app.post(
    "/evolucoes/{evolucao_id}/retificar",
    response_model=schemas.EvolucaoResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["Evoluções"],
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

    return _serializar_evolucao(retificacao)
