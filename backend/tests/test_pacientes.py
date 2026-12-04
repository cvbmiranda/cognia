import uuid
from datetime import UTC, datetime

from app import security
from app.models import Agendamento, AuditoriaLog, EvolucaoClinica, Paciente, Usuario


def test_criar_paciente_e_registrar_auditoria(client, usuario_teste, db_session):
    # Monta o JSON sem usuario_id (deve ser associado automaticamente ao JWT)
    payload = {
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


def test_criar_paciente_sem_nome_retorna_422(client):
    # Envia payload propositalmente sem o campo obrigatório nome_completo
    payload = {
        "telefone": "61999999999",
    }

    response = client.post("/pacientes/", json=payload)

    # Garante que o Pydantic barra dados incompletos antes de chegar no banco
    assert response.status_code == 422


def test_listar_pacientes_isola_usuario_filtra_busca_e_descriptografa(
    client, usuario_teste, db_session
):
    # Cria um segundo psicólogo para testar isolamento entre contas
    outro_usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dra. Outra Conta",
        email=f"outra_{uuid.uuid4().hex[:8]}@cognia.com",
        senha_hash="hash_falso",
        ativo=True,
    )
    db_session.add(outro_usuario)
    db_session.flush()

    # Paciente ativo do usuário logado (com dados clínicos criptografados)
    paciente_ativo = Paciente(
        usuario_id=usuario_teste.id,
        nome_completo="Ana Carolina Silva",
        telefone="61999990001",
        queixa_principal=security.encrypt_text("Insônia recorrente"),
        objetivos_terapeuticos=security.encrypt_text("Higiene do sono"),
        ativo=True,
    )
    # Paciente inativo do usuário logado (não deve vir quando apenas_ativos=True)
    paciente_inativo = Paciente(
        usuario_id=usuario_teste.id,
        nome_completo="Bruno Inativo",
        ativo=False,
    )
    # Paciente de outro psicólogo com nome parecido (nunca pode vazar na busca)
    paciente_outro = Paciente(
        usuario_id=outro_usuario.id,
        nome_completo="Ana Paula Outro Psicologo",
        ativo=True,
    )
    db_session.add_all([paciente_ativo, paciente_inativo, paciente_outro])
    db_session.flush()

    # 1. Busca padrão (apenas ativos do usuário logado) com filtro parcial case-insensitive
    resp = client.get("/pacientes/", params={"busca": "carolina"})
    assert resp.status_code == 200
    dados = resp.json()
    assert len(dados) == 1
    assert dados[0]["nome_completo"] == "Ana Carolina Silva"
    assert dados[0]["queixa_principal"] == "Insônia recorrente"
    assert dados[0]["objetivos_terapeuticos"] == "Higiene do sono"

    # 2. Com apenas_ativos=False deve trazer os 2 pacientes do usuário, mas não o do outro
    resp_todos = client.get("/pacientes/", params={"apenas_ativos": False})
    assert resp_todos.status_code == 200
    nomes = [p["nome_completo"] for p in resp_todos.json()]
    assert nomes == ["Ana Carolina Silva", "Bruno Inativo"]


def test_obter_paciente_por_id_e_bloqueio_idor(client, usuario_teste, db_session):
    outro_usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dr. Externo",
        email=f"externo_{uuid.uuid4().hex[:8]}@cognia.com",
        senha_hash="hash_falso",
        ativo=True,
    )
    db_session.add(outro_usuario)
    db_session.flush()

    meu_paciente = Paciente(
        usuario_id=usuario_teste.id,
        nome_completo="Carlos Dono",
        queixa_principal=security.encrypt_text("Estresse laboral"),
        ativo=True,
    )
    paciente_alheio = Paciente(
        usuario_id=outro_usuario.id,
        nome_completo="Daniel Alheio",
        ativo=True,
    )
    db_session.add_all([meu_paciente, paciente_alheio])
    db_session.flush()

    # Dono consegue acessar e recebe o campo descriptografado
    resp_ok = client.get(f"/pacientes/{meu_paciente.id}")
    assert resp_ok.status_code == 200
    assert resp_ok.json()["queixa_principal"] == "Estresse laboral"

    # Confirma registro de auditoria ao visualizar paciente
    log_vis = (
        db_session.query(AuditoriaLog)
        .filter(
            AuditoriaLog.acao == "VISUALIZAR_PACIENTE",
            AuditoriaLog.registro_id == str(meu_paciente.id),
            AuditoriaLog.usuario_id == usuario_teste.id,
        )
        .first()
    )
    assert log_vis is not None

    # Tentar acessar paciente de outro usuário retorna 404 (proteção contra IDOR)
    resp_negado = client.get(f"/pacientes/{paciente_alheio.id}")
    assert resp_negado.status_code == 404


def test_atualizar_paciente_parcial_criptografa_e_registra_auditoria(
    client, usuario_teste, db_session
):
    paciente = Paciente(
        usuario_id=usuario_teste.id,
        nome_completo="Fernanda Original",
        telefone="61988880000",
        queixa_principal=security.encrypt_text("Queixa inicial"),
        objetivos_terapeuticos=security.encrypt_text("Objetivo inicial"),
        ativo=True,
    )
    db_session.add(paciente)
    db_session.flush()

    # Atualiza só telefone, queixa_principal e inativa o paciente (sem mexer em nome/objetivos)
    resp = client.patch(
        f"/pacientes/{paciente.id}",
        json={
            "telefone": "61977771111",
            "queixa_principal": "Queixa atualizada",
            "ativo": False,
        },
    )

    assert resp.status_code == 200
    dados = resp.json()
    assert dados["nome_completo"] == "Fernanda Original"
    assert dados["telefone"] == "61977771111"
    assert dados["queixa_principal"] == "Queixa atualizada"
    assert dados["objetivos_terapeuticos"] == "Objetivo inicial"
    assert dados["ativo"] is False

    # Confirma no banco que a nova queixa foi salva criptografada e o log foi gravado
    db_session.refresh(paciente)
    assert paciente.queixa_principal != "Queixa atualizada"
    assert security.decrypt_text(paciente.queixa_principal) == "Queixa atualizada"

    log = (
        db_session.query(AuditoriaLog)
        .filter(
            AuditoriaLog.acao == "ATUALIZAR_PACIENTE",
            AuditoriaLog.registro_id == str(paciente.id),
        )
        .first()
    )
    assert log is not None


def test_atualizar_paciente_de_outro_usuario_retorna_404(client, db_session):
    outro_usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dr. Outro",
        email=f"outro_patch_{uuid.uuid4().hex[:8]}@cognia.com",
        senha_hash="hash_falso",
        ativo=True,
    )
    db_session.add(outro_usuario)
    db_session.flush()

    paciente_alheio = Paciente(
        usuario_id=outro_usuario.id,
        nome_completo="Paciente Protegido",
        ativo=True,
    )
    db_session.add(paciente_alheio)
    db_session.flush()

    resp = client.patch(
        f"/pacientes/{paciente_alheio.id}", json={"telefone": "61900000000"}
    )
    assert resp.status_code == 404


def test_paciente_campos_cfp_criptografados_e_editaveis(
    client, usuario_teste, db_session
):
    resp_create = client.post(
        "/pacientes/",
        json={
            "nome_completo": "Lucas Infantil",
            "telefone": "61999991111",
            "data_nascimento": "2018-05-14",
            "documento_identificacao": "123.456.789-00",
            "responsavel_legal": "Mariana Silva (Mãe)",
            "queixa_principal": "Dificuldade de atenção",
            "objetivos_terapeuticos": "Fortalecer controle inibitório",
            "registro_encerramento": "Acompanhamento em andamento",
        },
    )
    assert resp_create.status_code == 200
    criado = resp_create.json()
    assert criado["data_nascimento"] == "2018-05-14"
    assert criado["documento_identificacao"] == "123.456.789-00"
    assert criado["responsavel_legal"] == "Mariana Silva (Mãe)"
    assert criado["registro_encerramento"] == "Acompanhamento em andamento"

    # Verifica criptografia em repouso no banco
    paciente_db = (
        db_session.query(Paciente)
        .filter(Paciente.id == uuid.UUID(criado["id"]))
        .first()
    )
    assert paciente_db is not None
    assert paciente_db.documento_identificacao != "123.456.789-00"
    assert (
        security.decrypt_text(paciente_db.documento_identificacao) == "123.456.789-00"
    )
    assert paciente_db.registro_encerramento != "Acompanhamento em andamento"
    assert (
        security.decrypt_text(paciente_db.registro_encerramento)
        == "Acompanhamento em andamento"
    )

    # Atualiza encerramento e documento
    resp_patch = client.patch(
        f"/pacientes/{criado['id']}",
        json={
            "documento_identificacao": "987.654.321-99",
            "registro_encerramento": "Alta clínica com encaminhamento escolar.",
        },
    )
    assert resp_patch.status_code == 200
    atualizado = resp_patch.json()
    assert atualizado["documento_identificacao"] == "987.654.321-99"
    assert (
        atualizado["registro_encerramento"]
        == "Alta clínica com encaminhamento escolar."
    )
    assert atualizado["responsavel_legal"] == "Mariana Silva (Mãe)"

    db_session.refresh(paciente_db)
    assert paciente_db.documento_identificacao != "987.654.321-99"
    assert (
        security.decrypt_text(paciente_db.registro_encerramento)
        == "Alta clínica com encaminhamento escolar."
    )


def test_excluir_paciente_hibrido_com_rascunho_agendamento_bloqueio_cfp_e_idor(
    client, usuario_teste, db_session
):
    # 1. Paciente sem evolução finalizada (com agendamento + rascunho vinculados) -> 204
    pac_excluivel = Paciente(
        usuario_id=usuario_teste.id,
        nome_completo="Paciente Sem Finalizada",
        ativo=True,
    )
    # 2. Paciente com evolução finalizada -> 409 (guarda legal CFP)
    pac_protegido = Paciente(
        usuario_id=usuario_teste.id,
        nome_completo="Paciente Com Finalizada",
        ativo=True,
    )
    outro_usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dr. Outro Paciente Del",
        email=f"outro_del_pac_{uuid.uuid4().hex[:8]}@cognia.com",
        senha_hash="hash",
        ativo=True,
    )
    db_session.add_all([pac_excluivel, pac_protegido, outro_usuario])
    db_session.flush()

    pac_alheio = Paciente(
        usuario_id=outro_usuario.id,
        nome_completo="Paciente Alheio",
        ativo=True,
    )
    db_session.add(pac_alheio)
    db_session.flush()

    ag = Agendamento(
        paciente_id=pac_excluivel.id,
        usuario_id=usuario_teste.id,
        data_hora_inicio=datetime(2026, 12, 10, 10, 0, tzinfo=UTC),
        data_hora_fim=datetime(2026, 12, 10, 11, 0, tzinfo=UTC),
        status="Agendado",
    )
    db_session.add(ag)
    db_session.flush()

    ev_rasc = EvolucaoClinica(
        paciente_id=pac_excluivel.id,
        agendamento_id=ag.id,
        anotacoes_brutas=security.encrypt_text("Rascunho"),
        formato_documento="SOAP",
        status_documento="Rascunho",
    )
    ev_fin = EvolucaoClinica(
        paciente_id=pac_protegido.id,
        anotacoes_brutas=security.encrypt_text("Final"),
        texto_final=security.encrypt_text("Texto final assinado"),
        formato_documento="SOAP",
        status_documento="Finalizado",
        finalizado_em=datetime(2026, 12, 10, 12, 0, tzinfo=UTC),
    )
    db_session.add_all([ev_rasc, ev_fin])
    db_session.flush()

    pac_excluivel_id = pac_excluivel.id
    ag_id = ag.id
    ev_rasc_id = ev_rasc.id

    # Exclusão do paciente sem evolução finalizada (remove rascunho, agendamento e paciente)
    resp_ok = client.delete(f"/pacientes/{pac_excluivel_id}")
    assert resp_ok.status_code == 204
    assert (
        db_session.query(Paciente).filter(Paciente.id == pac_excluivel_id).first()
        is None
    )
    assert db_session.query(Agendamento).filter(Agendamento.id == ag_id).first() is None
    assert (
        db_session.query(EvolucaoClinica)
        .filter(EvolucaoClinica.id == ev_rasc_id)
        .first()
        is None
    )
    log = (
        db_session.query(AuditoriaLog)
        .filter(
            AuditoriaLog.acao == "EXCLUIR_PACIENTE",
            AuditoriaLog.registro_id == str(pac_excluivel_id),
            AuditoriaLog.usuario_id == usuario_teste.id,
        )
        .first()
    )
    assert log is not None

    # Paciente com evolução finalizada -> 409 Conflict
    resp_cfp = client.delete(f"/pacientes/{pac_protegido.id}")
    assert resp_cfp.status_code == 409
    assert "guarda legal" in resp_cfp.json()["detail"].lower()

    # Paciente de outro usuário -> 404 (IDOR)
    assert client.delete(f"/pacientes/{pac_alheio.id}").status_code == 404
