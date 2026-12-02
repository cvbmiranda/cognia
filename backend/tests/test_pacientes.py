from fastapi.testclient import TestClient
from app.main import app, get_current_user
import uuid
from app.models import AuditoriaLog

def test_criar_paciente_e_registrar_auditoria(client, usuario_teste, db_session):
    # Monta o JSON usando o ID do usuário temporário criado pela fixture
    payload = {
        "usuario_id": str(usuario_teste.id),
        "nome_completo": "Paciente de Teste Automatizado",
        "telefone": "61999999999",
        "queixa_principal": "Ansiedade com a faculdade",
        "objetivos_terapeuticos": "Organizar rotina de estudos",
    }

    # Dispara o POST na rota de pacientes
    response = client.post("/pacientes/", json=payload)

    # Valida status HTTP e campos retornados pela API
    assert response.status_code == 200
    dados = response.json()
    assert dados["nome_completo"] == "Paciente de Teste Automatizado"
    assert dados["usuario_id"] == str(usuario_teste.id)
    assert "id" in dados

    # Consulta a tabela de auditoria na mesma sessão para garantir que o log foi salvo
    log = (
        db_session.query(AuditoriaLog)
        .filter(
            AuditoriaLog.acao == "CRIAR_PACIENTE",
            AuditoriaLog.registro_id == dados["id"],
        )
        .first()
    )
    assert log is not None
    assert log.tabela_afetada == "pacientes"
    assert log.usuario_id == usuario_teste.id


def test_criar_paciente_sem_nome_retorna_422(client, usuario_teste):
    # Envia payload propositalmente sem o campo obrigatório nome_completo
    payload = {
        "usuario_id": str(usuario_teste.id),
        "telefone": "61999999999",
    }

    response = client.post("/pacientes/", json=payload)

    # Garante que o Pydantic barra dados incompletos antes de chegar no banco
    assert response.status_code == 422

