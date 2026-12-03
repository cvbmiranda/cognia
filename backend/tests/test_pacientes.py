import uuid

from app import security
from app.models import AuditoriaLog, Paciente, Usuario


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
