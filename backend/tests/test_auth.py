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
        db_session.query(Paciente)
        .filter(Paciente.id == uuid.UUID(paciente_id))
        .first()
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