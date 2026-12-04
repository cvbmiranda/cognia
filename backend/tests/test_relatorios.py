import uuid
from datetime import UTC, datetime

from app import security
from app.models import Agendamento, EvolucaoClinica, Paciente, Usuario


def test_relatorio_resumo_agenda_pendencias_uso_ia_e_finalizacao(
    client, usuario_teste, db_session
):
    paciente = Paciente(
        usuario_id=usuario_teste.id,
        nome_completo="Paciente Relatorio",
        ativo=True,
    )
    db_session.add(paciente)
    db_session.flush()

    # 1. Agendamentos em todos os status (2 Concluido, 1 Agendado, 1 Cancelado, 1 Falta)
    ag_concluido_sem_ev = Agendamento(
        paciente_id=paciente.id,
        usuario_id=usuario_teste.id,
        data_hora_inicio=datetime(2026, 12, 10, 10, 0, tzinfo=UTC),
        data_hora_fim=datetime(2026, 12, 10, 11, 0, tzinfo=UTC),
        status="Concluido",
    )
    ag_concluido_com_rascunho = Agendamento(
        paciente_id=paciente.id,
        usuario_id=usuario_teste.id,
        data_hora_inicio=datetime(2026, 12, 11, 10, 0, tzinfo=UTC),
        data_hora_fim=datetime(2026, 12, 11, 11, 0, tzinfo=UTC),
        status="Concluido",
    )
    ag_agendado = Agendamento(
        paciente_id=paciente.id,
        usuario_id=usuario_teste.id,
        data_hora_inicio=datetime(2026, 12, 12, 10, 0, tzinfo=UTC),
        data_hora_fim=datetime(2026, 12, 12, 11, 0, tzinfo=UTC),
        status="Agendado",
    )
    ag_cancelado = Agendamento(
        paciente_id=paciente.id,
        usuario_id=usuario_teste.id,
        data_hora_inicio=datetime(2026, 12, 13, 10, 0, tzinfo=UTC),
        data_hora_fim=datetime(2026, 12, 13, 11, 0, tzinfo=UTC),
        status="Cancelado",
    )
    ag_falta = Agendamento(
        paciente_id=paciente.id,
        usuario_id=usuario_teste.id,
        data_hora_inicio=datetime(2026, 12, 14, 10, 0, tzinfo=UTC),
        data_hora_fim=datetime(2026, 12, 14, 11, 0, tzinfo=UTC),
        status="Falta",
    )
    db_session.add_all(
        [
            ag_concluido_sem_ev,
            ag_concluido_com_rascunho,
            ag_agendado,
            ag_cancelado,
            ag_falta,
        ]
    )
    db_session.flush()

    # 2. Evoluções: 1 Rascunho vinculada, 1 Erro IA, 2 Finalizadas (com taxa 10.0 e 30.0) e 1 manual (taxa None)
    ev_rascunho = EvolucaoClinica(
        paciente_id=paciente.id,
        agendamento_id=ag_concluido_com_rascunho.id,
        anotacoes_brutas=security.encrypt_text("Nota rascunho"),
        rascunho_ia=security.encrypt_text("Rascunho IA"),
        formato_documento="SOAP",
        status_documento="Rascunho",
        created_at=datetime(2026, 12, 11, 11, 5, tzinfo=UTC),
    )
    ev_erro = EvolucaoClinica(
        paciente_id=paciente.id,
        anotacoes_brutas=security.encrypt_text("Nota erro"),
        formato_documento="DAP",
        status_documento="Erro IA",
        created_at=datetime(2026, 12, 11, 12, 0, tzinfo=UTC),
    )
    ev_fin_1 = EvolucaoClinica(
        paciente_id=paciente.id,
        anotacoes_brutas=security.encrypt_text("Nota fin 1"),
        texto_final=security.encrypt_text("Final 1"),
        formato_documento="SOAP",
        status_documento="Finalizado",
        taxa_edicao_ia=10.0,
        created_at=datetime(2026, 12, 10, 12, 0, tzinfo=UTC),
        finalizado_em=datetime(2026, 12, 10, 12, 10, tzinfo=UTC),
    )
    ev_fin_2 = EvolucaoClinica(
        paciente_id=paciente.id,
        anotacoes_brutas=security.encrypt_text("Nota fin 2"),
        texto_final=security.encrypt_text("Final 2"),
        formato_documento="LIVRE",
        status_documento="Finalizado",
        taxa_edicao_ia=30.0,
        created_at=datetime(2026, 12, 10, 13, 0, tzinfo=UTC),
        finalizado_em=datetime(2026, 12, 10, 13, 10, tzinfo=UTC),
    )
    ev_fin_manual = EvolucaoClinica(
        paciente_id=paciente.id,
        anotacoes_brutas=security.encrypt_text("Nota manual"),
        texto_final=security.encrypt_text("Final manual"),
        formato_documento="DAP",
        status_documento="Finalizado",
        taxa_edicao_ia=None,
        created_at=datetime(2026, 12, 10, 14, 0, tzinfo=UTC),
        finalizado_em=datetime(2026, 12, 10, 14, 10, tzinfo=UTC),
    )
    db_session.add_all([ev_rascunho, ev_erro, ev_fin_1, ev_fin_2, ev_fin_manual])
    db_session.flush()

    resp = client.get("/relatorios/resumo")
    assert resp.status_code == 200
    dados = resp.json()

    # Contagens da agenda e taxa de comparecimento: 2 / (2 + 1) = 66.67%
    assert dados["agenda"] == {
        "agendado": 1,
        "concluido": 2,
        "cancelado": 1,
        "falta": 1,
        "total": 5,
        "taxa_comparecimento": 66.67,
    }

    # Ambas as sessões concluídas ainda aparecem em sessoes_sem_evolucao (uma sem evolução, outra só em Rascunho)
    ids_sessoes_pendentes = {
        item["agendamento_id"] for item in dados["pendencias"]["sessoes_sem_evolucao"]
    }
    assert ids_sessoes_pendentes == {
        str(ag_concluido_sem_ev.id),
        str(ag_concluido_com_rascunho.id),
    }

    # Evoluções pendentes: Rascunho + Erro IA
    ids_ev_pendentes = {
        item["evolucao_id"] for item in dados["pendencias"]["evolucoes_pendentes"]
    }
    assert ids_ev_pendentes == {str(ev_rascunho.id), str(ev_erro.id)}

    # Uso de IA: 2 SOAP, 2 DAP, 1 LIVRE, 0 FICHA_CLINICA, 0 INFANTIL_ABA; 5 total, 3 finalizadas, média 20.0
    assert dados["uso_ia"] == {
        "por_formato": {
            "SOAP": 2,
            "DAP": 2,
            "LIVRE": 1,
            "FICHA_CLINICA": 0,
            "INFANTIL_ABA": 0,
        },
        "total_evolucoes": 5,
        "total_finalizadas": 3,
        "media_taxa_edicao_ia": 20.0,
    }

    # Ao finalizar ev_rascunho, ag_concluido_com_rascunho deve sair de sessoes_sem_evolucao
    resp_fin = client.patch(
        f"/evolucoes/{ev_rascunho.id}/finalizar",
        json={"texto_final": "Rascunho IA"},
    )
    assert resp_fin.status_code == 200

    resp_pos = client.get("/relatorios/resumo")
    assert resp_pos.status_code == 200
    ids_pos = {
        item["agendamento_id"]
        for item in resp_pos.json()["pendencias"]["sessoes_sem_evolucao"]
    }
    assert ids_pos == {str(ag_concluido_sem_ev.id)}


def test_relatorio_resumo_isolamento_multi_usuario_e_filtro_periodo(
    client_sem_auth, db_session
):
    # Cria dois profissionais isolados com tokens reais
    def _criar_e_logar(prefixo: str):
        email = f"{prefixo}_{uuid.uuid4().hex[:8]}@cognia.com"
        senha = "SenhaForte123!"
        user = Usuario(
            id=uuid.uuid4(),
            nome=f"Dr. {prefixo}",
            email=email,
            senha_hash=security.get_password_hash(senha),
            ativo=True,
        )
        db_session.add(user)
        db_session.flush()
        resp = client_sem_auth.post(
            "/login", data={"username": email, "password": senha}
        )
        assert resp.status_code == 200
        return user, {"Authorization": f"Bearer {resp.json()['access_token']}"}

    user_a, headers_a = _criar_e_logar("rel_a")
    user_b, headers_b = _criar_e_logar("rel_b")

    pac_a = Paciente(usuario_id=user_a.id, nome_completo="Paciente A", ativo=True)
    pac_b = Paciente(usuario_id=user_b.id, nome_completo="Paciente B", ativo=True)
    db_session.add_all([pac_a, pac_b])
    db_session.flush()

    # Usuário A tem agendamentos em novembro e dezembro + evolução em dezembro
    ag_a_nov = Agendamento(
        paciente_id=pac_a.id,
        usuario_id=user_a.id,
        data_hora_inicio=datetime(2026, 11, 15, 10, 0, tzinfo=UTC),
        data_hora_fim=datetime(2026, 11, 15, 11, 0, tzinfo=UTC),
        status="Concluido",
    )
    ag_a_dez = Agendamento(
        paciente_id=pac_a.id,
        usuario_id=user_a.id,
        data_hora_inicio=datetime(2026, 12, 15, 10, 0, tzinfo=UTC),
        data_hora_fim=datetime(2026, 12, 15, 11, 0, tzinfo=UTC),
        status="Concluido",
    )
    ev_a_dez = EvolucaoClinica(
        paciente_id=pac_a.id,
        anotacoes_brutas=security.encrypt_text("Nota A"),
        formato_documento="SOAP",
        status_documento="Rascunho",
        created_at=datetime(2026, 12, 15, 12, 0, tzinfo=UTC),
    )
    db_session.add_all([ag_a_nov, ag_a_dez, ev_a_dez])
    db_session.flush()

    # 1. Usuário B não vê nada do Usuário A
    resp_b = client_sem_auth.get("/relatorios/resumo", headers=headers_b)
    assert resp_b.status_code == 200
    dados_b = resp_b.json()
    assert dados_b["agenda"]["total"] == 0
    assert dados_b["agenda"]["taxa_comparecimento"] is None
    assert dados_b["pendencias"]["sessoes_sem_evolucao"] == []
    assert dados_b["pendencias"]["evolucoes_pendentes"] == []
    assert dados_b["uso_ia"]["total_evolucoes"] == 0
    assert dados_b["uso_ia"]["media_taxa_edicao_ia"] is None

    # 2. Filtro de período para Usuário A (apenas dezembro) exclui sessão de novembro
    resp_a_dez = client_sem_auth.get(
        "/relatorios/resumo",
        params={
            "data_inicio": "2026-12-01T00:00:00Z",
            "data_fim": "2026-12-31T23:59:59Z",
        },
        headers=headers_a,
    )
    assert resp_a_dez.status_code == 200
    dados_a = resp_a_dez.json()
    assert dados_a["agenda"]["total"] == 1
    assert dados_a["agenda"]["concluido"] == 1
    assert len(dados_a["pendencias"]["sessoes_sem_evolucao"]) == 1
    assert dados_a["pendencias"]["sessoes_sem_evolucao"][0]["agendamento_id"] == str(
        ag_a_dez.id
    )
    assert len(dados_a["pendencias"]["evolucoes_pendentes"]) == 1


def test_relatorio_resumo_contabiliza_ficha_clinica_e_infantil_aba(
    client, usuario_teste, db_session
):
    paciente = Paciente(
        usuario_id=usuario_teste.id,
        nome_completo="Paciente Novos Formatos",
        ativo=True,
    )
    db_session.add(paciente)
    db_session.flush()

    ev_ficha = EvolucaoClinica(
        paciente_id=paciente.id,
        anotacoes_brutas=security.encrypt_text("Nota ficha"),
        texto_final=security.encrypt_text("Final ficha"),
        formato_documento="FICHA_CLINICA",
        status_documento="Finalizado",
        created_at=datetime(2026, 12, 20, 10, 0, tzinfo=UTC),
        finalizado_em=datetime(2026, 12, 20, 10, 10, tzinfo=UTC),
    )
    ev_aba = EvolucaoClinica(
        paciente_id=paciente.id,
        anotacoes_brutas=security.encrypt_text("Nota aba"),
        rascunho_ia=security.encrypt_text("Rascunho aba"),
        formato_documento="INFANTIL_ABA",
        status_documento="Rascunho",
        created_at=datetime(2026, 12, 20, 11, 0, tzinfo=UTC),
    )
    db_session.add_all([ev_ficha, ev_aba])
    db_session.flush()

    resp = client.get("/relatorios/resumo")
    assert resp.status_code == 200
    uso_ia = resp.json()["uso_ia"]
    assert uso_ia["por_formato"]["FICHA_CLINICA"] == 1
    assert uso_ia["por_formato"]["INFANTIL_ABA"] == 1
    assert uso_ia["total_evolucoes"] == 2
    assert uso_ia["total_finalizadas"] == 1
