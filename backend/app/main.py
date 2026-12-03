import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import database, models
from app.database import SessionLocal
from app.routers import agendamentos, auth, evolucoes, pacientes, relatorios

logger = logging.getLogger(__name__)


def recuperar_evolucoes_presas(session_factory=None) -> int:
    """Marca como 'Erro IA' evoluções que ficaram presas em 'Processando' após reinício."""
    factory = session_factory or SessionLocal
    db = factory()
    try:
        presos = (
            db.query(models.EvolucaoClinica)
            .filter(
                models.EvolucaoClinica.status_documento
                == models.StatusDocumento.PROCESSANDO.value
            )
            .update(
                {
                    models.EvolucaoClinica.status_documento: models.StatusDocumento.ERRO_IA.value,
                },
                synchronize_session=False,
            )
        )
        if presos:
            db.commit()
            logger.warning(
                "Startup: %s evolução(ões) presa(s) em 'Processando' marcada(s) como 'Erro IA'.",
                presos,
            )
        return presos
    except Exception:
        db.rollback()
        logger.exception("Erro ao recuperar evoluções presas no startup.")
        return 0
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    database.test_connection()
    recuperar_evolucoes_presas()
    yield


app = FastAPI(title="CognIA API - Gestão Clínica", lifespan=lifespan)

cors_origins_env = os.getenv(
    "CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
)
cors_origins = [
    origin.strip() for origin in cors_origins_env.split(",") if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def read_root():
    return {"mensagem": "API CognIA operacional."}


@app.get("/health", tags=["Infraestrutura"])
def healthcheck():
    return {"status": "ok"}


app.include_router(auth.router)
app.include_router(pacientes.router)
app.include_router(agendamentos.router)
app.include_router(evolucoes.router)
app.include_router(relatorios.router)
