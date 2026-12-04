from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import get_db
from app.dependencies import get_current_user, registrar_auditoria
from app.security import (
    create_access_token,
    create_password_reset_token,
    get_password_hash,
    validar_fingerprint_senha,
    verify_password,
    verify_password_reset_token,
)
from app.services.email_service import enviar_email_redefinicao_senha

router = APIRouter(tags=["Autenticação"])

MENSAGEM_ESQUECI_SENHA = (
    "Se o e-mail estiver cadastrado, você receberá as instruções "
    "para redefinir sua senha."
)


@router.post("/usuarios/", response_model=schemas.UsuarioResponse, status_code=201)
def criar_usuario(usuario: schemas.UsuarioCreate, db: Session = Depends(get_db)):
    # Verifica se o email já existe para evitar erro 500
    if db.query(models.Usuario).filter(models.Usuario.email == usuario.email).first():
        raise HTTPException(status_code=400, detail="E-mail já cadastrado.")

    novo_usuario = models.Usuario(
        nome=usuario.nome.strip(),
        email=usuario.email,
        senha_hash=get_password_hash(usuario.senha),
        crp=usuario.crp.strip() if usuario.crp and usuario.crp.strip() else None,
        area_atuacao=(
            usuario.area_atuacao.strip()
            if usuario.area_atuacao and usuario.area_atuacao.strip()
            else None
        ),
    )
    db.add(novo_usuario)
    db.commit()
    db.refresh(novo_usuario)
    return novo_usuario


@router.get("/usuarios/me", response_model=schemas.UsuarioResponse)
def obter_perfil_usuario(
    current_user: models.Usuario = Depends(get_current_user),
):
    return current_user


@router.patch("/usuarios/me", response_model=schemas.UsuarioResponse)
def atualizar_perfil_usuario(
    dados: schemas.UsuarioUpdate,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    campos = dados.model_dump(exclude_unset=True)

    if "nome" in campos:
        if not campos["nome"] or not campos["nome"].strip():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="O campo nome não pode ser vazio.",
            )
        current_user.nome = campos["nome"].strip()

    if "crp" in campos:
        valor_crp = campos["crp"]
        current_user.crp = (
            valor_crp.strip() if valor_crp and valor_crp.strip() else None
        )

    if "area_atuacao" in campos:
        valor_area = campos["area_atuacao"]
        current_user.area_atuacao = (
            valor_area.strip() if valor_area and valor_area.strip() else None
        )

    db.commit()
    db.refresh(current_user)

    registrar_auditoria(
        db=db,
        usuario_id=str(current_user.id),
        acao="ATUALIZAR_PERFIL",
        tabela_afetada="usuarios",
        registro_id=str(current_user.id),
    )

    return current_user


@router.post("/usuarios/me/alterar-senha", status_code=status.HTTP_200_OK)
def alterar_senha_usuario(
    dados: schemas.AlterarSenhaRequest,
    db: Session = Depends(get_db),
    current_user: models.Usuario = Depends(get_current_user),
):
    if not verify_password(dados.senha_atual, current_user.senha_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Senha atual incorreta.",
        )

    if dados.nova_senha == dados.senha_atual:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A nova senha deve ser diferente da senha atual.",
        )

    current_user.senha_hash = get_password_hash(dados.nova_senha)
    db.commit()

    registrar_auditoria(
        db=db,
        usuario_id=str(current_user.id),
        acao="ALTERAR_SENHA",
        tabela_afetada="usuarios",
        registro_id=str(current_user.id),
    )

    return {"message": "Senha atualizada com sucesso."}


@router.post("/login")
def login(
    form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)
):
    user = (
        db.query(models.Usuario)
        .filter(models.Usuario.email == form_data.username)
        .first()
    )

    if (
        not user
        or user.ativo is not True
        or not verify_password(form_data.password, user.senha_hash)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-mail ou senha incorretos",
            headers={"WWW-Authenticate": "Bearer"},
        )

    access_token = create_access_token(data={"sub": str(user.id)})
    return {"access_token": access_token, "token_type": "bearer"}


@router.post("/esqueci-senha", status_code=status.HTTP_200_OK)
def esqueci_senha(
    dados: schemas.EsqueciSenhaRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    # Busca usuário ativo pelo e-mail, mas devolve sempre a mesma resposta (anti-enumeração)
    user = (
        db.query(models.Usuario)
        .filter(
            models.Usuario.email == dados.email,
            models.Usuario.ativo.is_(True),
        )
        .first()
    )

    if user:
        token = create_password_reset_token(
            usuario_id=str(user.id),
            senha_hash=user.senha_hash,
        )
        background_tasks.add_task(
            enviar_email_redefinicao_senha,
            user.email,
            user.nome,
            token,
        )
        registrar_auditoria(
            db=db,
            usuario_id=str(user.id),
            acao="SOLICITAR_REDEFINICAO_SENHA",
            tabela_afetada="usuarios",
            registro_id=str(user.id),
        )

    return {"message": MENSAGEM_ESQUECI_SENHA}


@router.post("/redefinir-senha", status_code=status.HTTP_200_OK)
def redefinir_senha(
    dados: schemas.RedefinirSenhaRequest,
    db: Session = Depends(get_db),
):
    payload = verify_password_reset_token(dados.token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Token inválido ou expirado.",
        )

    try:
        usuario_id = UUID(str(payload["sub"]))
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Token inválido ou expirado.",
        )

    user = (
        db.query(models.Usuario)
        .filter(
            models.Usuario.id == usuario_id,
            models.Usuario.ativo.is_(True),
        )
        .first()
    )

    if not user or not validar_fingerprint_senha(str(payload["fp"]), user.senha_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Token inválido ou expirado.",
        )

    user.senha_hash = get_password_hash(dados.nova_senha)
    db.commit()

    registrar_auditoria(
        db=db,
        usuario_id=str(user.id),
        acao="REDEFINIR_SENHA",
        tabela_afetada="usuarios",
        registro_id=str(user.id),
    )

    return {"message": "Senha redefinida com sucesso."}
