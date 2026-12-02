import uuid
from datetime import UTC, datetime, timedelta

from app.models import Agendamento, AuditoriaLog, EvolucaoClinica, StatusAgendamento


def _criar_paciente_auxiliar(client, usuario_teste):
    response = client.post(
        "/pacientes/",
        json={
            "usuario_id": str(usuario_teste.id),
            "nome_completo": "Paciente Evolução Teste",
            "telefone": "61988888888",
            "queixa_principal": "Stress laboral",
            "objetivos_terapeuticos": "Melhorar gestão do tempo",
        },
    )
    assert response.status_code == 200
    return response.json()["id"]


def test_criar_evolucao_com_ia_mockada(client, usuario_teste, monkeypatch):
    paciente_id = _criar_paciente_auxiliar(client, usuario_teste)

    # Substitui a chamada real ao Ollama por uma resposta imediata
    def fake_processar_evolucao(*args, **kwargs):
        return "Rascunho clínico gerado pelo mock da IA."

    monkeypatch.setattr("app.main.processar_evolucao_clinica", fake_processar_evolucao)

    payload = {
        "paciente_id": paciente_id,
        "anotacoes_brutas": "Paciente relatou melhoria no sono durante a semana.",
        "formato_documento": "LIVRE",
    }

    response = client.post("/evolucoes/", json=payload)

    assert response.status_code == 200
    dados = response.json()
    assert dados["paciente_id"] == paciente_id
    assert dados["status_documento"] == "Processando"
    assert dados["rascunho_ia"] is None

    # Consulta a evolução após a conclusão da tarefa em background
    resp_consulta = client.get(f"/evolucoes/{dados['id']}")
    assert resp_consulta.status_code == 200
    dados_processados = resp_consulta.json()
    assert (
        dados_processados["rascunho_ia"] == "Rascunho clínico gerado pelo mock da IA."
    )
    assert dados_processados["status_documento"] == "Rascunho"


def test_criar_evolucao_erro_ia_salva_status_erro(
    client, usuario_teste, db_session, monkeypatch
):
    paciente_id = _criar_paciente_auxiliar(client, usuario_teste)

    # Simula uma falha de comunicação/timeout com o Ollama
    def fake_erro_ia(*args, **kwargs):
        raise RuntimeError("Timeout simulado do Ollama")

    monkeypatch.setattr("app.main.processar_evolucao_clinica", fake_erro_ia)

    payload = {
        "paciente_id": paciente_id,
        "anotacoes_brutas": "Anotações para testar falha controlada da IA.",
        "formato_documento": "LIVRE",
    }

    resp = client.post("/evolucoes/", json=payload)
    assert resp.status_code == 200

    # Expira o cache da sessão do teste para ler o estado gravado pela tarefa em background
    db_session.expire_all()

    # Confirma que a base de dados aceitou o estado 'Erro IA' sem violar chk_status_documento
    evolucao = (
        db_session.query(EvolucaoClinica)
        .filter(EvolucaoClinica.paciente_id == paciente_id)
        .first()
    )
    assert evolucao is not None
    assert evolucao.status_documento == "Erro IA"


def test_finalizar_evolucao_e_registrar_auditoria(
    client, usuario_teste, db_session, monkeypatch
):
    paciente_id = _criar_paciente_auxiliar(client, usuario_teste)

    monkeypatch.setattr(
        "app.main.processar_evolucao_clinica",
        lambda *args, **kwargs: "Rascunho inicial da IA.",
    )

    resp_criar = client.post(
        "/evolucoes/",
        json={
            "paciente_id": paciente_id,
            "anotacoes_brutas": "Sessão focada em estratégias de enfrentamento.",
            "formato_documento": "LIVRE",
        },
    )
    assert resp_criar.status_code == 200
    evolucao_id = resp_criar.json()["id"]

    texto_revisado = "Evolução clínica revista e assinada pelo profissional."
    resp_finalizar = client.patch(
        f"/evolucoes/{evolucao_id}/finalizar",
        json={"texto_final": texto_revisado},
    )

    assert resp_finalizar.status_code == 200
    dados = resp_finalizar.json()
    assert dados["status_documento"] == "Finalizado"
    assert dados["texto_final"] == texto_revisado
    assert dados["finalizado_em"] is not None

    # Verifica se o log de auditoria da finalização foi efetivamente gravado
    log = (
        db_session.query(AuditoriaLog)
        .filter(AuditoriaLog.registro_id == evolucao_id)
        .first()
    )
    assert log is not None
    assert log.usuario_id == usuario_teste.id


def test_criar_evolucao_agendamento_duplicado_retorna_409(
    client, usuario_teste, db_session, monkeypatch
):
    paciente_id = _criar_paciente_auxiliar(client, usuario_teste)

    # Evita chamar o Ollama real durante o teste
    monkeypatch.setattr(
        "app.main.processar_evolucao_clinica",
        lambda *args, **kwargs: "Rascunho mockado.",
    )

    # Cria um agendamento real dentro da transação temporária para satisfazer a FK
    inicio = datetime.now(UTC)
    agendamento = Agendamento(
        id=uuid.uuid4(),
        paciente_id=uuid.UUID(paciente_id),
        usuario_id=usuario_teste.id,
        data_hora_inicio=inicio,
        data_hora_fim=inicio + timedelta(hours=1),
        status=StatusAgendamento.AGENDADO.value,
    )
    db_session.add(agendamento)
    db_session.flush()

    payload = {
        "paciente_id": paciente_id,
        "agendamento_id": str(agendamento.id),
        "anotacoes_brutas": "Primeira anotação da consulta.",
        "formato_documento": "LIVRE",
    }

    # Primeira chamada deve funcionar normalmente
    resp_1 = client.post("/evolucoes/", json=payload)
    assert resp_1.status_code == 200

    # Segunda chamada com o mesmo agendamento_id deve ser barrada com 409
    resp_2 = client.post("/evolucoes/", json=payload)
    assert resp_2.status_code == 409
    assert "agendamento" in resp_2.json()["detail"].lower()


def test_finalizar_evolucao_ja_finalizada_retorna_erro(
    client, usuario_teste, monkeypatch
):
    paciente_id = _criar_paciente_auxiliar(client, usuario_teste)

    # Evita chamar o Ollama real durante o teste
    monkeypatch.setattr(
        "app.main.processar_evolucao_clinica",
        lambda *args, **kwargs: "Rascunho inicial da IA.",
    )

    # 1. Cria a evolução normalmente
    resp_criar = client.post(
        "/evolucoes/",
        json={
            "paciente_id": paciente_id,
            "anotacoes_brutas": "Sessão de acompanhamento semanal.",
            "formato_documento": "LIVRE",
        },
    )
    assert resp_criar.status_code == 200
    evolucao_id = resp_criar.json()["id"]

    # 2. Primeira finalização deve funcionar (200 OK)
    resp_primeira = client.patch(
        f"/evolucoes/{evolucao_id}/finalizar",
        json={"texto_final": "Evolução original assinada."},
    )
    assert resp_primeira.status_code == 200

    # 3. Segunda tentativa na mesma evolução precisa ser barrada
    resp_segunda = client.patch(
        f"/evolucoes/{evolucao_id}/finalizar",
        json={"texto_final": "Tentativa de sobrescrever documento já assinado."},
    )
    # Aceita 400 (Bad Request) ou 409 (Conflict), dependendo do padrão da rota
    assert resp_segunda.status_code in (400, 409)
