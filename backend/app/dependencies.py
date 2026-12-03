from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app import models
from app.database import get_db
from app.models import AuditoriaLog
from app.security import ALGORITHM, SECRET_KEY

# Diz ao FastAPI onde é a rota de login
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")


def get_current_user(
    token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)
):
    """Dependência para injetar o usuário logado nas rotas"""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Credenciais inválidas ou expiradas",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        if payload.get("purpose") != "access":
            raise credentials_exception
        usuario_id: str | None = payload.get("sub")
        if usuario_id is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    user = db.query(models.Usuario).filter(models.Usuario.id == usuario_id).first()
    if user is None or user.ativo is not True:
        raise credentials_exception

    return user


def registrar_auditoria(
    db: Session,
    usuario_id: str,
    acao: str,
    tabela_afetada: str,
    registro_id: str | None = None,
    detalhes: str | None = None,
):
    novo_log = AuditoriaLog(
        usuario_id=usuario_id,
        acao=acao,
        tabela_afetada=tabela_afetada,
        registro_id=str(registro_id) if registro_id else None,
        detalhes=detalhes,
    )
    db.add(novo_log)
    db.commit()
