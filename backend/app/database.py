import logging
import os

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import declarative_base, sessionmaker
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_fixed

load_dotenv()

SQLALCHEMY_DATABASE_URL = os.getenv("DATABASE_URL")

engine = create_engine(SQLALCHEMY_DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


# Tenta conectar ao banco até 5 vezes, esperando 3 segundos entre cada tentativa
@retry(
    stop=stop_after_attempt(5),
    wait=wait_fixed(3),
    retry=retry_if_exception_type(OperationalError),
    before_sleep=lambda retry_state: logger.warning(
        "Tentando conectar ao banco de dados novamente..."
    ),
)
def test_connection():
    try:
        # Tenta abrir uma conexão real para forçar o erro se o banco não estiver pronto
        with engine.connect() as conn:
            logger.info("Conexão com o banco de dados estabelecida com sucesso!")
    except Exception as e:
        logger.error(f"Falha na conexão: {e}")
        raise e


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
