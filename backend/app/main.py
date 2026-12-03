from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import database
from app.routers import agendamentos, auth, evolucoes, pacientes

app = FastAPI(title="CognIA API - Gestão Clínica")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

database.test_connection()


@app.get("/")
def read_root():
    return {"mensagem": "API CognIA operacional."}


app.include_router(auth.router)
app.include_router(pacientes.router)
app.include_router(agendamentos.router)
app.include_router(evolucoes.router)
