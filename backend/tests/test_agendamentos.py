import uuid
from datetime import UTC, datetime

from app.models import Agendamento, Paciente, Usuario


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
        observacoes="Sessão de acompanhamento",
    )
    ag_cedo = Agendamento(
        paciente_id=paciente_a.id,
        usuario_id=usuario_teste.id,
        data_hora_inicio=datetime(2026, 12, 5, 9, 0, tzinfo=UTC),
        data_hora_fim=datetime(2026, 12, 5, 10, 0, tzinfo=UTC),
        status="Agendado",
        observacoes="Primeira consulta",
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
