import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import database
from app.routers import agendamentos, auth, evolucoes, pacientes

app = FastAPI(title="CognIA API - Gestão Clínica")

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

database.test_connection()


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
