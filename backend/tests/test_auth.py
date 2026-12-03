import uuid

from app import security
from app.models import Paciente, Usuario


def test_rota_protegida_sem_token_retorna_401(client_sem_auth):
    # Tenta criar um paciente sem enviar cabeçalho Authorization
    response = client_sem_auth.post(
        "/pacientes/",
        json={
            "usuario_id": str(uuid.uuid4()),
            "nome_completo": "Invasor Teste",
            "telefone": "61999999999",
            "queixa_principal": "Teste",
            "objetivos_terapeuticos": "Teste",
        },
    )

    # Sem token JWT, a API precisa barrar na entrada
    assert response.status_code == 401


def test_rota_protegida_com_token_invalido_retorna_401(client_sem_auth):
    # Envia um token falso/corrompido no cabeçalho Bearer
    headers = {"Authorization": "Bearer token_falso_invalido_123"}

    response = client_sem_auth.post(
        "/pacientes/",
        json={
            "usuario_id": str(uuid.uuid4()),
            "nome_completo": "Invasor Token Falso",
            "telefone": "61999999999",
            "queixa_principal": "Teste",
            "objetivos_terapeuticos": "Teste",
        },
        headers=headers,
    )

    assert response.status_code == 401


def test_login_sucesso_e_acesso_com_token_real(client_sem_auth, db_session):
    email_teste = f"auth_{uuid.uuid4().hex[:8]}@cognia.com"
    senha_plana = "SenhaForte123!"

    # VERIFIQUE o nome da função de hash no seu app/security.py
    usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dra. Auth Teste",
        email=email_teste,
        senha_hash=security.get_password_hash(senha_plana),
        ativo=True,
    )
    db_session.add(usuario)
    db_session.flush()

    resp_login = client_sem_auth.post(
        "/login",
        data={"username": email_teste, "password": senha_plana},
    )

    assert resp_login.status_code == 200
    body = resp_login.json()
    assert "access_token" in body

    # Usa o token JWT real devolvido pelo login para chamar uma rota protegida
    token = body["access_token"]
    resp_paciente = client_sem_auth.post(
        "/pacientes/",
        json={
            "usuario_id": str(usuario.id),
            "nome_completo": "Paciente Via Token Real",
            "telefone": "61999999999",
            "queixa_principal": "Dificuldade para dormir",
            "objetivos_terapeuticos": "Regular rotina de sono",
        },
        headers={"Authorization": f"Bearer {token}"},
    )

    assert resp_paciente.status_code == 200
    paciente_id = resp_paciente.json()["id"]

    # Validação extra de segurança: busca direto no banco para confirmar que
    # os campos sensíveis NÃO foram salvos em texto aberto
    paciente_db = (
        db_session.query(Paciente).filter(Paciente.id == uuid.UUID(paciente_id)).first()
    )
    assert paciente_db is not None
    assert paciente_db.queixa_principal != "Dificuldade para dormir"
    assert paciente_db.objetivos_terapeuticos != "Regular rotina de sono"


def test_login_senha_incorreta_retorna_401(client_sem_auth, db_session):
    email_teste = f"erro_{uuid.uuid4().hex[:8]}@cognia.com"

    # Cria o usuário com uma senha real, mas tenta logar com outra
    usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dr. Senha Errada",
        email=email_teste,
        senha_hash=security.get_password_hash("SenhaCorreta123!"),
        ativo=True,
    )
    db_session.add(usuario)
    db_session.flush()

    resp_login = client_sem_auth.post(
        "/login",
        data={"username": email_teste, "password": "SenhaErrada999"},
    )

    assert resp_login.status_code == 401


def _criar_usuario_e_logar(client_sem_auth, db_session, prefixo):
    # Helper para criar um psicólogo temporário e devolver (usuario, headers_jwt)
    email = f"{prefixo}_{uuid.uuid4().hex[:8]}@cognia.com"
    senha = "SenhaForte123!"

    usuario = Usuario(
        id=uuid.uuid4(),
        nome=f"Dr. {prefixo}",
        email=email,
        senha_hash=security.get_password_hash(senha),
        ativo=True,
    )
    db_session.add(usuario)
    db_session.flush()

    # Faz login real para obter o token JWT desse profissional específico
    resp_login = client_sem_auth.post(
        "/login",
        data={"username": email, "password": senha},
    )
    assert resp_login.status_code == 200
    token = resp_login.json()["access_token"]

    return usuario, {"Authorization": f"Bearer {token}"}


def test_isolamento_usuario_nao_acessa_dados_de_outro(
    client_sem_auth, db_session, monkeypatch
):
    # Evita chamar o Ollama real durante o teste
    monkeypatch.setattr(
        "app.services.evolucao_background.processar_evolucao_clinica",
        lambda *args, **kwargs: "Rascunho mockado.",
    )

    # 1. Cria dois profissionais diferentes, cada um com seu próprio token JWT
    usuario_a, headers_a = _criar_usuario_e_logar(
        client_sem_auth, db_session, "psico_a"
    )
    _, headers_b = _criar_usuario_e_logar(client_sem_auth, db_session, "psico_b")

    # 2. Psicólogo A cria um paciente e uma evolução clínica
    resp_paciente = client_sem_auth.post(
        "/pacientes/",
        json={
            "usuario_id": str(usuario_a.id),
            "nome_completo": "Paciente Exclusivo do A",
            "telefone": "61999999999",
            "queixa_principal": "Queixa sigilosa",
            "objetivos_terapeuticos": "Objetivo sigiloso",
        },
        headers=headers_a,
    )
    assert resp_paciente.status_code == 200
    paciente_id = resp_paciente.json()["id"]

    resp_evolucao = client_sem_auth.post(
        "/evolucoes/",
        json={
            "paciente_id": paciente_id,
            "anotacoes_brutas": "Anotação privada da sessão.",
            "formato_documento": "LIVRE",
        },
        headers=headers_a,
    )
    assert resp_evolucao.status_code == 200
    evolucao_id = resp_evolucao.json()["id"]

    # 3. Psicólogo B tenta criar uma evolução para o paciente do Psicólogo A
    resp_invasao_criar = client_sem_auth.post(
        "/evolucoes/",
        json={
            "paciente_id": paciente_id,
            "anotacoes_brutas": "Tentativa de invasão.",
            "formato_documento": "LIVRE",
        },
        headers=headers_b,
    )
    # Aceita 403 (Proibido) ou 404 (Não encontrado para este usuário)
    assert resp_invasao_criar.status_code in (403, 404)

    # 4. Psicólogo B tenta finalizar a evolução do Psicólogo A
    resp_invasao_finalizar = client_sem_auth.patch(
        f"/evolucoes/{evolucao_id}/finalizar",
        json={"texto_final": "Texto adulterado por outro profissional."},
        headers=headers_b,
    )
    assert resp_invasao_finalizar.status_code in (403, 404)
