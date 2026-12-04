import uuid
from datetime import timedelta

from app import security
from app.models import AuditoriaLog, Paciente, Usuario


def test_rota_protegida_sem_token_retorna_401(client_sem_auth):
    # Tenta criar um paciente sem enviar cabeçalho Authorization
    response = client_sem_auth.post(
        "/pacientes/",
        json={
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
    _, headers_a = _criar_usuario_e_logar(client_sem_auth, db_session, "psico_a")
    _, headers_b = _criar_usuario_e_logar(client_sem_auth, db_session, "psico_b")

    # 2. Psicólogo A cria um paciente e uma evolução clínica
    resp_paciente = client_sem_auth.post(
        "/pacientes/",
        json={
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


def test_esqueci_senha_anti_enumeracao_retorna_200_igual(
    client_sem_auth, db_session, monkeypatch
):
    envios = []
    monkeypatch.setattr(
        "app.routers.auth.enviar_email_redefinicao_senha",
        lambda email, nome, token: envios.append((email, nome, token)),
    )

    email_existente = f"reset_{uuid.uuid4().hex[:8]}@cognia.com"
    usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dra. Reset",
        email=email_existente,
        senha_hash=security.get_password_hash("SenhaAntiga123!"),
        ativo=True,
    )
    db_session.add(usuario)
    db_session.flush()

    resp_existente = client_sem_auth.post(
        "/esqueci-senha", json={"email": email_existente}
    )
    resp_inexistente = client_sem_auth.post(
        "/esqueci-senha",
        json={"email": f"naoexiste_{uuid.uuid4().hex[:8]}@cognia.com"},
    )

    assert resp_existente.status_code == 200
    assert resp_inexistente.status_code == 200
    assert resp_existente.json() == resp_inexistente.json()
    assert len(envios) == 1
    assert envios[0][0] == email_existente

    # Confirma log de auditoria para a solicitação do usuário existente
    log = (
        db_session.query(AuditoriaLog)
        .filter(
            AuditoriaLog.acao == "SOLICITAR_REDEFINICAO_SENHA",
            AuditoriaLog.registro_id == str(usuario.id),
        )
        .first()
    )
    assert log is not None


def test_redefinir_senha_fluxo_completo_uso_unico_e_auditoria(
    client_sem_auth, db_session
):
    email = f"fluxo_reset_{uuid.uuid4().hex[:8]}@cognia.com"
    senha_antiga = "SenhaAntiga123!"
    senha_nova = "NovaSenhaForte456!"

    usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dr. Fluxo Reset",
        email=email,
        senha_hash=security.get_password_hash(senha_antiga),
        ativo=True,
    )
    db_session.add(usuario)
    db_session.flush()

    token = security.create_password_reset_token(
        usuario_id=str(usuario.id),
        senha_hash=usuario.senha_hash,
    )

    # 1. Redefinição válida
    resp_reset = client_sem_auth.post(
        "/redefinir-senha",
        json={"token": token, "nova_senha": senha_nova},
    )
    assert resp_reset.status_code == 200

    # 2. Login funciona com a nova senha e falha com a antiga
    resp_login_nova = client_sem_auth.post(
        "/login", data={"username": email, "password": senha_nova}
    )
    assert resp_login_nova.status_code == 200

    resp_login_antiga = client_sem_auth.post(
        "/login", data={"username": email, "password": senha_antiga}
    )
    assert resp_login_antiga.status_code == 401

    # 3. Reutilizar o mesmo token deve falhar com 400 (uso único via fingerprint do hash)
    resp_reuso = client_sem_auth.post(
        "/redefinir-senha",
        json={"token": token, "nova_senha": "OutraSenha789!"},
    )
    assert resp_reuso.status_code == 400

    # 4. Log de auditoria da redefinição foi gravado
    log = (
        db_session.query(AuditoriaLog)
        .filter(
            AuditoriaLog.acao == "REDEFINIR_SENHA",
            AuditoriaLog.registro_id == str(usuario.id),
        )
        .first()
    )
    assert log is not None


def test_redefinir_senha_token_invalido_ou_expirado_retorna_400(
    client_sem_auth, db_session
):
    usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dra. Token Expirado",
        email=f"expirado_{uuid.uuid4().hex[:8]}@cognia.com",
        senha_hash=security.get_password_hash("SenhaInicial123!"),
        ativo=True,
    )
    db_session.add(usuario)
    db_session.flush()

    # Token malformado
    resp_invalido = client_sem_auth.post(
        "/redefinir-senha",
        json={"token": "token_invalido_qualquer", "nova_senha": "NovaSenha123!"},
    )
    assert resp_invalido.status_code == 400

    # Token JWT expirado
    token_expirado = security.create_password_reset_token(
        usuario_id=str(usuario.id),
        senha_hash=usuario.senha_hash,
        expires_delta=timedelta(minutes=-1),
    )
    resp_expirado = client_sem_auth.post(
        "/redefinir-senha",
        json={"token": token_expirado, "nova_senha": "NovaSenha123!"},
    )
    assert resp_expirado.status_code == 400


def test_token_password_reset_nao_acessa_rota_protegida_retorna_401(
    client_sem_auth, db_session
):
    usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dra. Isolamento JWT",
        email=f"jwt_iso_{uuid.uuid4().hex[:8]}@cognia.com",
        senha_hash=security.get_password_hash("SenhaForte123!"),
        ativo=True,
    )
    db_session.add(usuario)
    db_session.flush()

    reset_token = security.create_password_reset_token(
        usuario_id=str(usuario.id),
        senha_hash=usuario.senha_hash,
    )

    resp = client_sem_auth.get(
        "/pacientes/",
        headers={"Authorization": f"Bearer {reset_token}"},
    )
    assert resp.status_code == 401


def test_usuario_inativo_nao_loga_nem_acessa_rota_protegida(
    client_sem_auth, db_session
):
    email = f"inativo_{uuid.uuid4().hex[:8]}@cognia.com"
    senha = "SenhaForte123!"
    usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dr. Inativo",
        email=email,
        senha_hash=security.get_password_hash(senha),
        ativo=True,
    )
    db_session.add(usuario)
    db_session.flush()

    # Emite um token de acesso enquanto o usuário ainda está ativo
    resp_login_ok = client_sem_auth.post(
        "/login", data={"username": email, "password": senha}
    )
    assert resp_login_ok.status_code == 200
    token = resp_login_ok.json()["access_token"]

    # Desativa o usuário no banco
    usuario.ativo = False
    db_session.flush()

    # Não consegue mais logar
    resp_login_negado = client_sem_auth.post(
        "/login", data={"username": email, "password": senha}
    )
    assert resp_login_negado.status_code == 401

    # Nem acessar rotas protegidas com o token emitido anteriormente
    resp_rota_negada = client_sem_auth.get(
        "/pacientes/", headers={"Authorization": f"Bearer {token}"}
    )
    assert resp_rota_negada.status_code == 401


def test_cadastro_senha_curta_retorna_422(client_sem_auth):
    for senha_curta in ("a", "12", "123", "1234", "12345"):
        resp = client_sem_auth.post(
            "/usuarios/",
            json={
                "nome": "Dr. Senha Curta",
                "email": f"curta_{uuid.uuid4().hex[:8]}@cognia.com",
                "senha": senha_curta,
            },
        )
        assert resp.status_code == 422


def test_obter_e_atualizar_perfil_profissional_com_auditoria(
    client, usuario_teste, db_session
):
    resp_get = client.get("/usuarios/me")
    assert resp_get.status_code == 200
    assert resp_get.json()["email"] == usuario_teste.email
    assert resp_get.json()["crp"] is None
    assert resp_get.json()["area_atuacao"] is None

    resp_patch = client.patch(
        "/usuarios/me",
        json={
            "nome": "Dra. Ana Paula Souza",
            "crp": "CRP 01/12345",
            "area_atuacao": "Psicologia (ABA)",
        },
    )
    assert resp_patch.status_code == 200
    dados = resp_patch.json()
    assert dados["nome"] == "Dra. Ana Paula Souza"
    assert dados["crp"] == "CRP 01/12345"
    assert dados["area_atuacao"] == "Psicologia (ABA)"

    log = (
        db_session.query(AuditoriaLog)
        .filter(
            AuditoriaLog.acao == "ATUALIZAR_PERFIL",
            AuditoriaLog.usuario_id == usuario_teste.id,
        )
        .first()
    )
    assert log is not None

    # Nome vazio deve ser rejeitado com 422
    resp_vazio = client.patch("/usuarios/me", json={"nome": "   "})
    assert resp_vazio.status_code == 422


def test_alterar_senha_usuario_autenticado_e_validacoes(client_sem_auth, db_session):
    email = f"alterar_senha_{uuid.uuid4().hex[:8]}@cognia.com"
    senha_atual = "SenhaAtual123!"
    nova_senha = "NovaSenhaSegura456!"

    usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dr. Alterar Senha",
        email=email,
        senha_hash=security.get_password_hash(senha_atual),
        ativo=True,
    )
    db_session.add(usuario)
    db_session.flush()

    resp_login = client_sem_auth.post(
        "/login", data={"username": email, "password": senha_atual}
    )
    assert resp_login.status_code == 200
    headers = {"Authorization": f"Bearer {resp_login.json()['access_token']}"}

    # 1. Senha atual errada -> 400
    resp_errada = client_sem_auth.post(
        "/usuarios/me/alterar-senha",
        json={"senha_atual": "Errada999!", "nova_senha": nova_senha},
        headers=headers,
    )
    assert resp_errada.status_code == 400

    # 2. Senha curta (<6) -> 422
    resp_curta = client_sem_auth.post(
        "/usuarios/me/alterar-senha",
        json={"senha_atual": senha_atual, "nova_senha": "12345"},
        headers=headers,
    )
    assert resp_curta.status_code == 422

    # 3. Nova senha igual à atual -> 400
    resp_igual = client_sem_auth.post(
        "/usuarios/me/alterar-senha",
        json={"senha_atual": senha_atual, "nova_senha": senha_atual},
        headers=headers,
    )
    assert resp_igual.status_code == 400

    # 4. Alteração válida -> 200 + auditoria + login com senha nova
    resp_ok = client_sem_auth.post(
        "/usuarios/me/alterar-senha",
        json={"senha_atual": senha_atual, "nova_senha": nova_senha},
        headers=headers,
    )
    assert resp_ok.status_code == 200

    log = (
        db_session.query(AuditoriaLog)
        .filter(
            AuditoriaLog.acao == "ALTERAR_SENHA",
            AuditoriaLog.usuario_id == usuario.id,
        )
        .first()
    )
    assert log is not None

    resp_login_novo = client_sem_auth.post(
        "/login", data={"username": email, "password": nova_senha}
    )
    assert resp_login_novo.status_code == 200

    resp_login_antigo = client_sem_auth.post(
        "/login", data={"username": email, "password": senha_atual}
    )
    assert resp_login_antigo.status_code == 401
