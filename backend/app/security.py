import os
from datetime import datetime, timedelta, timezone
from cryptography.fernet import Fernet
from dotenv import load_dotenv
from passlib.context import CryptContext
from jose import jwt, JWTError

# Carrega as variáveis do arquivo .env
load_dotenv()

# Puxa os segredos de segurança do .env
ENCRYPTION_KEY = os.getenv("ENCRYPTION_KEY")
SECRET_KEY = os.getenv("SECRET_KEY")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60

# Trava de segurança: impede o backend de subir se faltar alguma chave
if not ENCRYPTION_KEY or not SECRET_KEY:
    raise ValueError("FALHA CRÍTICA: ENCRYPTION_KEY ou SECRET_KEY ausentes no arquivo .env.")

# ==========================================
# 1. CRIPTOGRAFIA DE DADOS SENSÍVEIS (Fernet)
# ==========================================
fernet = Fernet(ENCRYPTION_KEY.encode())

def encrypt_text(text: str | None) -> str | None:
    """Recebe um texto em claro e devolve a string criptografada."""
    if not text:
        return None
    return fernet.encrypt(text.encode('utf-8')).decode('utf-8')

def decrypt_text(encrypted_text: str | None) -> str | None:
    """Recebe o texto criptografado do banco e devolve em claro."""
    if not encrypted_text:
        return None
    return fernet.decrypt(encrypted_text.encode('utf-8')).decode('utf-8')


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
    """Gera o crachá JWT com o ID do usuário embutido"""
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt