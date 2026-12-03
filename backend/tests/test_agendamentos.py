import uuid
from datetime import UTC, datetime

from app import security
from app.models import Agendamento, AuditoriaLog, Paciente, Usuario


def test_listar_agendamentos_com_filtros_e_isolamento(
    client, usuario_teste, db_session
):
    outro_usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dr. Outro Horario",
        email=f"agenda_{uuid.uuid4().hex[:8]}@cognia.com",
        senha_hash="hash_falso",
        ativo=True,
    )
    db_session.add(outro_usuario)
    db_session.flush()

    paciente_a = Paciente(
        usuario_id=usuario_teste.id, nome_completo="Paciente A", ativo=True
    )
    paciente_b = Paciente(
        usuario_id=usuario_teste.id, nome_completo="Paciente B", ativo=True
    )
    paciente_outro = Paciente(
        usuario_id=outro_usuario.id, nome_completo="Paciente Outro", ativo=True
    )
    db_session.add_all([paciente_a, paciente_b, paciente_outro])
    db_session.flush()

    # Dois horários sem conflito para o usuário logado + um de outro usuário
    ag_tarde = Agendamento(
        paciente_id=paciente_b.id,
        usuario_id=usuario_teste.id,
        data_hora_inicio=datetime(2026, 12, 10, 14, 0, tzinfo=UTC),
        data_hora_fim=datetime(2026, 12, 10, 15, 0, tzinfo=UTC),
        status="Agendado",
        observacoes=security.encrypt_text("Sessão de acompanhamento"),
    )
    ag_cedo = Agendamento(
        paciente_id=paciente_a.id,
        usuario_id=usuario_teste.id,
        data_hora_inicio=datetime(2026, 12, 5, 9, 0, tzinfo=UTC),
        data_hora_fim=datetime(2026, 12, 5, 10, 0, tzinfo=UTC),
        status="Agendado",
        observacoes=security.encrypt_text("Primeira consulta"),
    )
    ag_outro = Agendamento(
        paciente_id=paciente_outro.id,
        usuario_id=outro_usuario.id,
        data_hora_inicio=datetime(2026, 12, 6, 11, 0, tzinfo=UTC),
        data_hora_fim=datetime(2026, 12, 6, 12, 0, tzinfo=UTC),
        status="Agendado",
    )
    db_session.add_all([ag_tarde, ag_cedo, ag_outro])
    db_session.flush()

    # 1. Sem filtros: retorna apenas os do usuário logado em ordem cronológica ascendente
    resp = client.get("/agendamentos/")
    assert resp.status_code == 200
    dados = resp.json()
    assert [a["id"] for a in dados] == [str(ag_cedo.id), str(ag_tarde.id)]

    # 2. Filtro por janela de datas (data_inicio e data_fim)
    resp_periodo = client.get(
        "/agendamentos/",
        params={
            "data_inicio": "2026-12-09T00:00:00Z",
            "data_fim": "2026-12-11T00:00:00Z",
        },
    )
    assert resp_periodo.status_code == 200
    assert [a["id"] for a in resp_periodo.json()] == [str(ag_tarde.id)]

    # 3. Filtro por paciente_id e status
    resp_paciente = client.get(
        "/agendamentos/",
        params={"paciente_id": str(paciente_a.id), "status": "Agendado"},
    )
    assert resp_paciente.status_code == 200
    assert [a["id"] for a in resp_paciente.json()] == [str(ag_cedo.id)]

    # 4. Filtro por status sem correspondência retorna lista vazia
    resp_vazio = client.get("/agendamentos/", params={"status": "Cancelado"})
    assert resp_vazio.status_code == 200
    assert resp_vazio.json() == []


def test_atualizar_agendamento_status_horario_validacoes_e_idor(
    client, usuario_teste, db_session
):
    outro_usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dra. Outra Agenda",
        email=f"agenda_patch_{uuid.uuid4().hex[:8]}@cognia.com",
        senha_hash="hash_falso",
        ativo=True,
    )
    db_session.add(outro_usuario)
    db_session.flush()

    meu_paciente = Paciente(
        usuario_id=usuario_teste.id, nome_completo="Paciente Agenda", ativo=True
    )
    paciente_outro = Paciente(
        usuario_id=outro_usuario.id, nome_completo="Paciente Alheio", ativo=True
    )
    db_session.add_all([meu_paciente, paciente_outro])
    db_session.flush()

    meu_agendamento = Agendamento(
        paciente_id=meu_paciente.id,
        usuario_id=usuario_teste.id,
        data_hora_inicio=datetime(2026, 12, 15, 14, 0, tzinfo=UTC),
        data_hora_fim=datetime(2026, 12, 15, 15, 0, tzinfo=UTC),
        status="Agendado",
    )
    agendamento_alheio = Agendamento(
        paciente_id=paciente_outro.id,
        usuario_id=outro_usuario.id,
        data_hora_inicio=datetime(2026, 12, 15, 16, 0, tzinfo=UTC),
        data_hora_fim=datetime(2026, 12, 15, 17, 0, tzinfo=UTC),
        status="Agendado",
    )
    db_session.add_all([meu_agendamento, agendamento_alheio])
    db_session.flush()

    # 1. Atualização válida de status e observações
    resp_ok = client.patch(
        f"/agendamentos/{meu_agendamento.id}",
        json={"status": "Concluido", "observacoes": "Sessão realizada no horário"},
    )
    assert resp_ok.status_code == 200
    assert resp_ok.json()["status"] == "Concluido"
    assert resp_ok.json()["observacoes"] == "Sessão realizada no horário"

    # 2. Status fora do Enum deve ser barrado pelo Pydantic com 422
    resp_status_invalido = client.patch(
        f"/agendamentos/{meu_agendamento.id}",
        json={"status": "RemarcadoInvalido"},
    )
    assert resp_status_invalido.status_code == 422

    # 3. Horário final menor ou igual ao inicial deve retornar 422
    resp_horario_invalido = client.patch(
        f"/agendamentos/{meu_agendamento.id}",
        json={"data_hora_fim": "2026-12-15T13:00:00Z"},
    )
    assert resp_horario_invalido.status_code == 422

    # 4. Tentar alterar agendamento de outro usuário retorna 404 (IDOR)
    resp_idor = client.patch(
        f"/agendamentos/{agendamento_alheio.id}",
        json={"status": "Cancelado"},
    )
    assert resp_idor.status_code == 404


def test_criar_e_atualizar_agendamento_criptografa_observacoes_e_associa_usuario(
    client, usuario_teste, db_session
):
    paciente = Paciente(
        usuario_id=usuario_teste.id, nome_completo="Paciente Cripto Agenda", ativo=True
    )
    db_session.add(paciente)
    db_session.flush()

    # 1. POST sem usuario_id no JSON deve associar automaticamente ao usuario_teste
    resp_post = client.post(
        "/agendamentos/",
        json={
            "paciente_id": str(paciente.id),
            "data_hora_inicio": "2026-12-21T10:00:00Z",
            "data_hora_fim": "2026-12-21T11:00:00Z",
            "observacoes": "Observação clínica sigilosa",
        },
    )
    assert resp_post.status_code == 200
    dados_post = resp_post.json()
    assert dados_post["usuario_id"] == str(usuario_teste.id)
    assert dados_post["observacoes"] == "Observação clínica sigilosa"

    # Confirma no banco que observacoes foi salvo criptografado no POST
    ag_db = (
        db_session.query(Agendamento)
        .filter(Agendamento.id == uuid.UUID(dados_post["id"]))
        .first()
    )
    assert ag_db is not None
    assert ag_db.observacoes != "Observação clínica sigilosa"
    assert security.decrypt_text(ag_db.observacoes) == "Observação clínica sigilosa"

    # 2. GET devolve observacoes descriptografado
    resp_get = client.get("/agendamentos/", params={"paciente_id": str(paciente.id)})
    assert resp_get.status_code == 200
    assert resp_get.json()[0]["observacoes"] == "Observação clínica sigilosa"

    # 3. PATCH atualiza observacoes criptografado no banco e retorna descriptografado
    resp_patch = client.patch(
        f"/agendamentos/{dados_post['id']}",
        json={"observacoes": "Observação atualizada com sigilo"},
    )
    assert resp_patch.status_code == 200
    assert resp_patch.json()["observacoes"] == "Observação atualizada com sigilo"

    db_session.refresh(ag_db)
    assert ag_db.observacoes != "Observação atualizada com sigilo"
    assert (
        security.decrypt_text(ag_db.observacoes) == "Observação atualizada com sigilo"
    )

    # Confirma logs de auditoria para CRIAR_AGENDAMENTO e ATUALIZAR_AGENDAMENTO
    acoes_auditoria = {
        log.acao
        for log in db_session.query(AuditoriaLog)
        .filter(
            AuditoriaLog.registro_id == dados_post["id"],
            AuditoriaLog.usuario_id == usuario_teste.id,
        )
        .all()
    }
    assert {"CRIAR_AGENDAMENTO", "ATUALIZAR_AGENDAMENTO"}.issubset(acoes_auditoria)

    # 4. POST com observacoes=None funciona normalmente sem erro
    resp_sem_obs = client.post(
        "/agendamentos/",
        json={
            "paciente_id": str(paciente.id),
            "data_hora_inicio": "2026-12-22T10:00:00Z",
            "data_hora_fim": "2026-12-22T11:00:00Z",
            "observacoes": None,
        },
    )
    assert resp_sem_obs.status_code == 200
    assert resp_sem_obs.json()["observacoes"] is None


def test_criar_agendamento_horario_invalido_e_status_invalido_retorna_422(
    client, usuario_teste, db_session
):
    paciente = Paciente(
        usuario_id=usuario_teste.id, nome_completo="Paciente Validacao", ativo=True
    )
    db_session.add(paciente)
    db_session.flush()

    # 1. fim < inicio deve retornar 422
    resp_menor = client.post(
        "/agendamentos/",
        json={
            "paciente_id": str(paciente.id),
            "data_hora_inicio": "2026-12-23T14:00:00Z",
            "data_hora_fim": "2026-12-23T13:00:00Z",
        },
    )
    assert resp_menor.status_code == 422

    # 2. fim == inicio deve retornar 422
    resp_igual = client.post(
        "/agendamentos/",
        json={
            "paciente_id": str(paciente.id),
            "data_hora_inicio": "2026-12-23T14:00:00Z",
            "data_hora_fim": "2026-12-23T14:00:00Z",
        },
    )
    assert resp_igual.status_code == 422

    # 3. status fora do Enum deve retornar 422 sem expor erros crus do Postgres
    resp_status = client.post(
        "/agendamentos/",
        json={
            "paciente_id": str(paciente.id),
            "data_hora_inicio": "2026-12-23T14:00:00Z",
            "data_hora_fim": "2026-12-23T15:00:00Z",
            "status": "StatusInvalido",
        },
    )
    assert resp_status.status_code == 422
    assert "psycopg" not in resp_status.text.lower()
    assert "chk_status_agendamento" not in resp_status.text.lower()
