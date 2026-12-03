import hashlib
import hmac
import os
from datetime import UTC, datetime, timedelta

from cryptography.fernet import Fernet
from dotenv import load_dotenv
from jose import JWTError, jwt
from passlib.context import CryptContext

# Carrega as variáveis do arquivo .env
load_dotenv()

# Puxa os segredos de segurança do .env
ENCRYPTION_KEY = os.getenv("ENCRYPTION_KEY")
SECRET_KEY = os.getenv("SECRET_KEY")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60
PASSWORD_RESET_EXPIRE_MINUTES = 15

# Trava de segurança: impede o backend de subir se faltar alguma chave
if not ENCRYPTION_KEY or not SECRET_KEY:
    raise ValueError(
        "FALHA CRÍTICA: ENCRYPTION_KEY ou SECRET_KEY ausentes no arquivo .env."
    )

# ==========================================
# 1. CRIPTOGRAFIA DE DADOS SENSÍVEIS (Fernet)
# ==========================================
fernet = Fernet(ENCRYPTION_KEY.encode())


def encrypt_text(text: str | None) -> str | None:
    """Recebe um texto em claro e devolve a string criptografada."""
    if not text:
        return None
    return fernet.encrypt(text.encode("utf-8")).decode("utf-8")


def decrypt_text(encrypted_text: str | None) -> str | None:
    """Recebe o texto criptografado do banco e devolve em claro."""
    if not encrypted_text:
        return None
    return fernet.decrypt(encrypted_text.encode("utf-8")).decode("utf-8")


# ==========================================
# 2. AUTENTICAÇÃO E HASH DE SENHAS (Argon2 / JWT)
# ==========================================
pwd_context = CryptContext(schemes=["argon2"], deprecated="auto")


def get_password_hash(password: str) -> str:
    """Gera o hash da senha em texto puro usando Argon2"""
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifica se a senha bate com o hash salvo"""
    return pwd_context.verify(plain_password, hashed_password)


def create_access_token(data: dict):
    """Gera o crachá JWT de acesso com o ID do usuário embutido"""
    to_encode = data.copy()
    expire = datetime.now(UTC) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire, "purpose": "access"})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def gerar_fingerprint_senha(senha_hash: str) -> str:
    """Deriva um fingerprint curto (SHA-256) do hash atual sem expor o hash cru."""
    return hashlib.sha256(senha_hash.encode("utf-8")).hexdigest()[:16]


def validar_fingerprint_senha(token_fp: str, senha_hash_atual: str) -> bool:
    """Compara em tempo constante o fingerprint do token com o hash atual no banco."""
    esperado = gerar_fingerprint_senha(senha_hash_atual)
    return hmac.compare_digest(token_fp, esperado)


def create_password_reset_token(
    usuario_id: str,
    senha_hash: str,
    expires_delta: timedelta | None = None,
) -> str:
    """Gera JWT de uso único com expiração curta (15 min) para redefinição de senha."""
    expire = datetime.now(UTC) + (
        expires_delta or timedelta(minutes=PASSWORD_RESET_EXPIRE_MINUTES)
    )
    payload = {
        "sub": str(usuario_id),
        "purpose": "password_reset",
        "fp": gerar_fingerprint_senha(senha_hash),
        "exp": expire,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def verify_password_reset_token(token: str) -> dict | None:
    """Valida assinatura, expiração e purpose do token de redefinição de senha."""
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        return None

    if payload.get("purpose") != "password_reset":
        return None
    if not payload.get("sub") or not payload.get("fp"):
        return None

    return payload
