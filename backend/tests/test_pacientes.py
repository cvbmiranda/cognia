import uuid

from app import security
from app.models import AuditoriaLog, Paciente, Usuario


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

    # Tentar acessar paciente de outro usuário retorna 404 (proteção contra IDOR)
    resp_negado = client.get(f"/pacientes/{paciente_alheio.id}")
    assert resp_negado.status_code == 404
