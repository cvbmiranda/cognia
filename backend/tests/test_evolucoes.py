import uuid
from datetime import UTC, date, datetime, timedelta

from app import security
from app.models import (
    Agendamento,
    AuditoriaLog,
    EvolucaoClinica,
    Paciente,
    StatusAgendamento,
    Usuario,
)
from app.services import evolucao_background
from app.services.pdf_service import (
    _formatar_data_hora,
    _formatar_rotulo_formato,
    gerar_pdf_evolucao,
)


def _criar_paciente_auxiliar(client, usuario_teste):
    response = client.post(
        "/pacientes/",
        json={
            "nome_completo": "Paciente Evolução Teste",
            "telefone": "61988888888",
            "queixa_principal": "Stress laboral",
            "objetivos_terapeuticos": "Melhorar gestão do tempo",
        },
    )
    assert response.status_code == 200
    return response.json()["id"]


def test_criar_evolucao_com_ia_mockada(client, usuario_teste, db_session, monkeypatch):
    paciente_id = _criar_paciente_auxiliar(client, usuario_teste)

    # Substitui a chamada real ao Ollama por uma resposta imediata
    def fake_processar_evolucao(*args, **kwargs):
        return "Rascunho clínico gerado pelo mock da IA."

    monkeypatch.setattr(
        "app.services.evolucao_background.processar_evolucao_clinica",
        fake_processar_evolucao,
    )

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

    # Confirma logs de auditoria de criação e visualização da evolução
    acoes_auditoria = {
        log.acao
        for log in db_session.query(AuditoriaLog)
        .filter(
            AuditoriaLog.registro_id == dados["id"],
            AuditoriaLog.usuario_id == usuario_teste.id,
        )
        .all()
    }
    assert {"CRIAR_EVOLUCAO", "VISUALIZAR_EVOLUCAO"}.issubset(acoes_auditoria)


def test_criar_evolucao_erro_ia_salva_status_erro(
    client, usuario_teste, db_session, monkeypatch
):
    paciente_id = _criar_paciente_auxiliar(client, usuario_teste)

    # Simula uma falha de comunicação/timeout com o Ollama
    def fake_erro_ia(*args, **kwargs):
        raise RuntimeError("Timeout simulado do Ollama")

    monkeypatch.setattr(
        "app.services.evolucao_background.processar_evolucao_clinica", fake_erro_ia
    )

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
        "app.services.evolucao_background.processar_evolucao_clinica",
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
        "app.services.evolucao_background.processar_evolucao_clinica",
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
        "app.services.evolucao_background.processar_evolucao_clinica",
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


def test_listar_evolucoes_paciente_ordena_filtra_e_bloqueia_idor(
    client, usuario_teste, db_session
):
    outro_usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dra. Terceira",
        email=f"terceira_{uuid.uuid4().hex[:8]}@cognia.com",
        senha_hash="hash_falso",
        ativo=True,
    )
    db_session.add(outro_usuario)
    db_session.flush()

    meu_paciente = Paciente(
        usuario_id=usuario_teste.id,
        nome_completo="Paciente Evolucoes",
        ativo=True,
    )
    paciente_alheio = Paciente(
        usuario_id=outro_usuario.id,
        nome_completo="Paciente De Outro",
        ativo=True,
    )
    db_session.add_all([meu_paciente, paciente_alheio])
    db_session.flush()

    # Datas explícitas porque no Postgres NOW() congela no início da transação do teste
    ev_antiga = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        anotacoes_brutas=security.encrypt_text("Sessão 1"),
        rascunho_ia=security.encrypt_text("Rascunho 1"),
        formato_documento="SOAP",
        status_documento="Finalizado",
        created_at=datetime(2026, 12, 1, 10, 0, tzinfo=UTC),
    )
    ev_recente = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        anotacoes_brutas=security.encrypt_text("Sessão 2"),
        rascunho_ia=security.encrypt_text("Rascunho 2"),
        formato_documento="SOAP",
        status_documento="Rascunho",
        created_at=datetime(2026, 12, 2, 10, 0, tzinfo=UTC),
    )
    db_session.add_all([ev_antiga, ev_recente])
    db_session.flush()

    # 1. Lista geral deve vir da mais recente para a mais antiga e descriptografada
    resp = client.get(f"/pacientes/{meu_paciente.id}/evolucoes")
    assert resp.status_code == 200
    dados = resp.json()
    assert [e["anotacoes_brutas"] for e in dados] == ["Sessão 2", "Sessão 1"]

    # 2. Filtro por status_documento retorna apenas o status pedido
    resp_filtro = client.get(
        f"/pacientes/{meu_paciente.id}/evolucoes",
        params={"status_documento": "Finalizado"},
    )
    assert resp_filtro.status_code == 200
    dados_filtro = resp_filtro.json()
    assert len(dados_filtro) == 1
    assert dados_filtro[0]["anotacoes_brutas"] == "Sessão 1"

    # 3. Tentar listar evoluções de paciente de outro usuário retorna 404
    resp_negado = client.get(f"/pacientes/{paciente_alheio.id}/evolucoes")
    assert resp_negado.status_code == 404


def test_reprocessar_evolucao_erro_ia_sucesso_e_bloqueios(
    client, usuario_teste, db_session, monkeypatch
):
    outro_usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dra. Reproc Alheio",
        email=f"reproc_{uuid.uuid4().hex[:8]}@cognia.com",
        senha_hash="hash_falso",
        ativo=True,
    )
    db_session.add(outro_usuario)
    db_session.flush()

    meu_paciente = Paciente(
        usuario_id=usuario_teste.id,
        nome_completo="Paciente Reprocessar",
        objetivos_terapeuticos=security.encrypt_text("Reduzir ansiedade"),
        ativo=True,
    )
    paciente_outro = Paciente(
        usuario_id=outro_usuario.id,
        nome_completo="Paciente Outro",
        ativo=True,
    )
    db_session.add_all([meu_paciente, paciente_outro])
    db_session.flush()

    ev_erro = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        anotacoes_brutas=security.encrypt_text("Paciente relatou melhora no sono."),
        formato_documento="SOAP",
        status_documento="Erro IA",
    )
    ev_processando = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        anotacoes_brutas=security.encrypt_text("Em andamento"),
        formato_documento="SOAP",
        status_documento="Processando",
    )
    ev_finalizada = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        anotacoes_brutas=security.encrypt_text("Já fechada"),
        texto_final=security.encrypt_text("Texto fechado"),
        formato_documento="SOAP",
        status_documento="Finalizado",
        finalizado_em=datetime.now(UTC),
    )
    ev_alheia = EvolucaoClinica(
        paciente_id=paciente_outro.id,
        anotacoes_brutas=security.encrypt_text("Alheia"),
        formato_documento="SOAP",
        status_documento="Erro IA",
    )
    db_session.add_all([ev_erro, ev_processando, ev_finalizada, ev_alheia])
    db_session.flush()

    # Mock da chamada ao Ollama para rodar instantaneamente no teste
    monkeypatch.setattr(
        evolucao_background,
        "processar_evolucao_clinica",
        lambda **kwargs: "D: Relatou melhora no sono.\nA: Sem dados.\nP: Sem dados.",
    )

    # 1. Reprocessar evolução com "Erro IA" trocando formato para DAP
    resp = client.post(
        f"/evolucoes/{ev_erro.id}/reprocessar",
        json={"formato_documento": "DAP"},
    )
    assert resp.status_code == 200
    assert resp.json()["status_documento"] == "Processando"
    assert resp.json()["formato_documento"] == "DAP"

    # Consulta o GET após a BackgroundTask terminar no TestClient
    resp_get = client.get(f"/evolucoes/{ev_erro.id}")
    assert resp_get.status_code == 200
    dados_get = resp_get.json()
    assert dados_get["status_documento"] == "Rascunho"
    assert "D: Relatou melhora no sono." in dados_get["rascunho_ia"]

    # 2. Bloqueios de estado e isolamento (IDOR)
    assert client.post(f"/evolucoes/{ev_processando.id}/reprocessar").status_code == 409
    assert client.post(f"/evolucoes/{ev_finalizada.id}/reprocessar").status_code == 400
    assert client.post(f"/evolucoes/{ev_alheia.id}/reprocessar").status_code == 404


def test_retificar_evolucao_finalizada_preserva_original_e_audita(
    client, usuario_teste, db_session
):
    outro_usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dr. Retif Alheio",
        email=f"retif_{uuid.uuid4().hex[:8]}@cognia.com",
        senha_hash="hash_falso",
        ativo=True,
    )
    db_session.add(outro_usuario)
    db_session.flush()

    meu_paciente = Paciente(
        usuario_id=usuario_teste.id, nome_completo="Paciente Retificacao", ativo=True
    )
    paciente_outro = Paciente(
        usuario_id=outro_usuario.id, nome_completo="Paciente Alheio", ativo=True
    )
    db_session.add_all([meu_paciente, paciente_outro])
    db_session.flush()

    # Vincula um agendamento à evolução original para provar que a retificação não bate na UNIQUE
    agendamento = Agendamento(
        paciente_id=meu_paciente.id,
        usuario_id=usuario_teste.id,
        data_hora_inicio=datetime(2026, 12, 20, 10, 0, tzinfo=UTC),
        data_hora_fim=datetime(2026, 12, 20, 11, 0, tzinfo=UTC),
        status="Concluido",
    )
    db_session.add(agendamento)
    db_session.flush()

    ev_original = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        agendamento_id=agendamento.id,
        anotacoes_brutas=security.encrypt_text("Anotação original"),
        texto_final=security.encrypt_text("Texto original imutável"),
        formato_documento="SOAP",
        status_documento="Finalizado",
        finalizado_em=datetime.now(UTC),
    )
    ev_rascunho = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        anotacoes_brutas=security.encrypt_text("Ainda em rascunho"),
        formato_documento="SOAP",
        status_documento="Rascunho",
    )
    ev_alheia = EvolucaoClinica(
        paciente_id=paciente_outro.id,
        anotacoes_brutas=security.encrypt_text("Alheia"),
        texto_final=security.encrypt_text("Fechada alheia"),
        formato_documento="SOAP",
        status_documento="Finalizado",
        finalizado_em=datetime.now(UTC),
    )
    db_session.add_all([ev_original, ev_rascunho, ev_alheia])
    db_session.flush()

    # 1. Retificação válida de evolução finalizada
    resp = client.post(
        f"/evolucoes/{ev_original.id}/retificar",
        json={
            "texto_final": "Texto retificado com ajuste na data da intervenção.",
            "motivo": "Correção de data registrada na sessão",
        },
    )
    assert resp.status_code == 201
    dados = resp.json()
    assert dados["id"] != str(ev_original.id)
    assert dados["evolucao_retificada_id"] == str(ev_original.id)
    assert dados["agendamento_id"] is None
    assert dados["status_documento"] == "Finalizado"
    assert dados["texto_final"] == "Texto retificado com ajuste na data da intervenção."
    assert dados["anotacoes_brutas"] == "Correção de data registrada na sessão"
    assert dados["finalizado_em"] is not None

    # 2. Evolução original permanece intacta no banco
    db_session.refresh(ev_original)
    assert security.decrypt_text(ev_original.texto_final) == "Texto original imutável"

    # 3. Log de auditoria gravado
    log = (
        db_session.query(AuditoriaLog)
        .filter(
            AuditoriaLog.acao == "RETIFICAR_EVOLUCAO",
            AuditoriaLog.registro_id == dados["id"],
        )
        .first()
    )
    assert log is not None

    # 4. Bloqueios: não retifica rascunho (400), texto vazio (422) nem de outro usuário (404)
    assert (
        client.post(
            f"/evolucoes/{ev_rascunho.id}/retificar",
            json={"texto_final": "Tentativa inválida"},
        ).status_code
        == 400
    )
    assert (
        client.post(
            f"/evolucoes/{ev_original.id}/retificar",
            json={"texto_final": "   "},
        ).status_code
        == 422
    )
    assert (
        client.post(
            f"/evolucoes/{ev_alheia.id}/retificar",
            json={"texto_final": "Acesso indevido"},
        ).status_code
        == 404
    )


def test_listar_retificacoes_evolucao_ordem_cronologica_e_idor(
    client, usuario_teste, db_session
):
    outro_usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dra. Retif Lista Alheia",
        email=f"retif_lista_{uuid.uuid4().hex[:8]}@cognia.com",
        senha_hash="hash_falso",
        ativo=True,
    )
    db_session.add(outro_usuario)
    db_session.flush()

    meu_paciente = Paciente(
        usuario_id=usuario_teste.id,
        nome_completo="Paciente Lista Retificacoes",
        ativo=True,
    )
    paciente_outro = Paciente(
        usuario_id=outro_usuario.id,
        nome_completo="Paciente Alheio Retif",
        ativo=True,
    )
    db_session.add_all([meu_paciente, paciente_outro])
    db_session.flush()

    ev_original = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        anotacoes_brutas=security.encrypt_text("Sessão original"),
        texto_final=security.encrypt_text("Texto original"),
        formato_documento="SOAP",
        status_documento="Finalizado",
        created_at=datetime(2026, 12, 1, 10, 0, tzinfo=UTC),
        finalizado_em=datetime(2026, 12, 1, 10, 30, tzinfo=UTC),
    )
    ev_alheia = EvolucaoClinica(
        paciente_id=paciente_outro.id,
        anotacoes_brutas=security.encrypt_text("Sessão alheia"),
        texto_final=security.encrypt_text("Texto alheio"),
        formato_documento="SOAP",
        status_documento="Finalizado",
        finalizado_em=datetime(2026, 12, 1, 11, 0, tzinfo=UTC),
    )
    db_session.add_all([ev_original, ev_alheia])
    db_session.flush()

    # Insere duas retificações fora de ordem para validar ordenação cronológica ascendente
    retif_2 = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        evolucao_retificada_id=ev_original.id,
        anotacoes_brutas=security.encrypt_text("Segunda correção"),
        texto_final=security.encrypt_text("Texto retificado 2"),
        formato_documento="SOAP",
        status_documento="Finalizado",
        created_at=datetime(2026, 12, 3, 15, 0, tzinfo=UTC),
        finalizado_em=datetime(2026, 12, 3, 15, 0, tzinfo=UTC),
    )
    retif_1 = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        evolucao_retificada_id=ev_original.id,
        anotacoes_brutas=security.encrypt_text("Primeira correção"),
        texto_final=security.encrypt_text("Texto retificado 1"),
        formato_documento="SOAP",
        status_documento="Finalizado",
        created_at=datetime(2026, 12, 2, 12, 0, tzinfo=UTC),
        finalizado_em=datetime(2026, 12, 2, 12, 0, tzinfo=UTC),
    )
    db_session.add_all([retif_2, retif_1])
    db_session.flush()

    # 1. Retorna retificações descriptografadas em ordem cronológica ascendente
    resp = client.get(f"/evolucoes/{ev_original.id}/retificacoes")
    assert resp.status_code == 200
    dados = resp.json()
    assert len(dados) == 2
    assert [r["texto_final"] for r in dados] == [
        "Texto retificado 1",
        "Texto retificado 2",
    ]
    assert [r["anotacoes_brutas"] for r in dados] == [
        "Primeira correção",
        "Segunda correção",
    ]
    assert all(r["evolucao_retificada_id"] == str(ev_original.id) for r in dados)

    # 2. Bloqueio IDOR: tentar listar retificações de evolução de outro usuário retorna 404
    resp_idor = client.get(f"/evolucoes/{ev_alheia.id}/retificacoes")
    assert resp_idor.status_code == 404


def test_criar_evolucao_agendamento_outro_usuario_ou_paciente_retorna_404(
    client, usuario_teste, db_session, monkeypatch
):
    monkeypatch.setattr(
        "app.services.evolucao_background.processar_evolucao_clinica",
        lambda *args, **kwargs: "Rascunho mockado.",
    )

    outro_usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dr. Outro Agendamento",
        email=f"outro_ag_{uuid.uuid4().hex[:8]}@cognia.com",
        senha_hash="hash_falso",
        ativo=True,
    )
    db_session.add(outro_usuario)
    db_session.flush()

    meu_paciente_1 = Paciente(
        usuario_id=usuario_teste.id, nome_completo="Meu Paciente 1", ativo=True
    )
    meu_paciente_2 = Paciente(
        usuario_id=usuario_teste.id, nome_completo="Meu Paciente 2", ativo=True
    )
    paciente_outro = Paciente(
        usuario_id=outro_usuario.id, nome_completo="Paciente Alheio", ativo=True
    )
    db_session.add_all([meu_paciente_1, meu_paciente_2, paciente_outro])
    db_session.flush()

    ag_outro_usuario = Agendamento(
        paciente_id=paciente_outro.id,
        usuario_id=outro_usuario.id,
        data_hora_inicio=datetime(2026, 12, 24, 10, 0, tzinfo=UTC),
        data_hora_fim=datetime(2026, 12, 24, 11, 0, tzinfo=UTC),
        status="Agendado",
    )
    ag_outro_paciente = Agendamento(
        paciente_id=meu_paciente_2.id,
        usuario_id=usuario_teste.id,
        data_hora_inicio=datetime(2026, 12, 24, 14, 0, tzinfo=UTC),
        data_hora_fim=datetime(2026, 12, 24, 15, 0, tzinfo=UTC),
        status="Agendado",
    )
    db_session.add_all([ag_outro_usuario, ag_outro_paciente])
    db_session.flush()

    # 1. Agendamento de outro usuário -> 404
    resp_outro_user = client.post(
        "/evolucoes/",
        json={
            "paciente_id": str(meu_paciente_1.id),
            "agendamento_id": str(ag_outro_usuario.id),
            "anotacoes_brutas": "Tentativa com agendamento alheio.",
            "formato_documento": "SOAP",
        },
    )
    assert resp_outro_user.status_code == 404

    # 2. Agendamento de outro paciente do mesmo usuário -> 404
    resp_outro_pac = client.post(
        "/evolucoes/",
        json={
            "paciente_id": str(meu_paciente_1.id),
            "agendamento_id": str(ag_outro_paciente.id),
            "anotacoes_brutas": "Tentativa com agendamento de outro paciente.",
            "formato_documento": "SOAP",
        },
    )
    assert resp_outro_pac.status_code == 404


def test_criar_evolucao_formato_invalido_retorna_422(client, usuario_teste):
    paciente_id = _criar_paciente_auxiliar(client, usuario_teste)

    resp = client.post(
        "/evolucoes/",
        json={
            "paciente_id": paciente_id,
            "anotacoes_brutas": "Teste formato inválido.",
            "formato_documento": "FORMATO_INEXISTENTE",
        },
    )
    assert resp.status_code == 422
    assert "psycopg" not in resp.text.lower()
    assert "chk_formato_documento" not in resp.text.lower()


def test_finalizar_texto_vazio_processando_e_worker_nao_sobrescreve_finalizado(
    client, usuario_teste, db_session, monkeypatch
):
    paciente = Paciente(
        usuario_id=usuario_teste.id, nome_completo="Paciente Corrida", ativo=True
    )
    db_session.add(paciente)
    db_session.flush()

    ev_processando = EvolucaoClinica(
        paciente_id=paciente.id,
        anotacoes_brutas=security.encrypt_text("Anotações em processamento"),
        formato_documento="SOAP",
        status_documento="Processando",
    )
    ev_finalizada = EvolucaoClinica(
        paciente_id=paciente.id,
        anotacoes_brutas=security.encrypt_text("Anotações fechadas"),
        texto_final=security.encrypt_text("Documento imutável assinado."),
        formato_documento="SOAP",
        status_documento="Finalizado",
        finalizado_em=datetime.now(UTC),
    )
    db_session.add_all([ev_processando, ev_finalizada])
    db_session.flush()

    # 1. Finalizar com texto vazio ou só espaços -> 422
    assert (
        client.patch(
            f"/evolucoes/{ev_processando.id}/finalizar",
            json={"texto_final": ""},
        ).status_code
        == 422
    )
    assert (
        client.patch(
            f"/evolucoes/{ev_processando.id}/finalizar",
            json={"texto_final": "   "},
        ).status_code
        == 422
    )

    # 2. Finalizar evolução ainda em "Processando" -> 409
    resp_proc = client.patch(
        f"/evolucoes/{ev_processando.id}/finalizar",
        json={"texto_final": "Tentativa durante processamento"},
    )
    assert resp_proc.status_code == 409

    # 3. Worker em background NUNCA sobrescreve evolução já "Finalizado" (sucesso ou erro)
    monkeypatch.setattr(
        evolucao_background,
        "processar_evolucao_clinica",
        lambda **kwargs: "Rascunho tardio que não pode sobrescrever.",
    )
    evolucao_background.processar_evolucao_em_background(
        evolucao_id=ev_finalizada.id,
        anotacoes_brutas="Anotações fechadas",
        formato_documento="SOAP",
    )
    db_session.expire_all()
    ev_check = (
        db_session.query(EvolucaoClinica)
        .filter(EvolucaoClinica.id == ev_finalizada.id)
        .first()
    )
    assert ev_check is not None
    assert ev_check.status_documento == "Finalizado"
    assert security.decrypt_text(ev_check.texto_final) == "Documento imutável assinado."
    assert ev_check.rascunho_ia is None


def test_obter_evolucao_processando_nao_polui_auditoria(
    client, usuario_teste, db_session
):
    paciente = Paciente(
        usuario_id=usuario_teste.id, nome_completo="Paciente Polling", ativo=True
    )
    db_session.add(paciente)
    db_session.flush()

    ev_processando = EvolucaoClinica(
        paciente_id=paciente.id,
        anotacoes_brutas=security.encrypt_text("Aguardando IA"),
        formato_documento="SOAP",
        status_documento="Processando",
    )
    ev_finalizada = EvolucaoClinica(
        paciente_id=paciente.id,
        anotacoes_brutas=security.encrypt_text("Já finalizada"),
        texto_final=security.encrypt_text("Texto pronto"),
        formato_documento="SOAP",
        status_documento="Finalizado",
        finalizado_em=datetime.now(UTC),
    )
    db_session.add_all([ev_processando, ev_finalizada])
    db_session.flush()

    # Polling enquanto em "Processando" não deve gravar VISUALIZAR_EVOLUCAO
    resp_proc = client.get(f"/evolucoes/{ev_processando.id}")
    assert resp_proc.status_code == 200
    log_proc = (
        db_session.query(AuditoriaLog)
        .filter(
            AuditoriaLog.acao == "VISUALIZAR_EVOLUCAO",
            AuditoriaLog.registro_id == str(ev_processando.id),
        )
        .first()
    )
    assert log_proc is None

    # Visualizar evolução "Finalizado" deve gravar VISUALIZAR_EVOLUCAO normalmente
    resp_fin = client.get(f"/evolucoes/{ev_finalizada.id}")
    assert resp_fin.status_code == 200
    log_fin = (
        db_session.query(AuditoriaLog)
        .filter(
            AuditoriaLog.acao == "VISUALIZAR_EVOLUCAO",
            AuditoriaLog.registro_id == str(ev_finalizada.id),
        )
        .first()
    )
    assert log_fin is not None


def test_taxa_edicao_ia_na_finalizacao_identico_parcial_e_manual(
    client, usuario_teste, db_session
):
    paciente = Paciente(
        usuario_id=usuario_teste.id, nome_completo="Paciente Metrica IA", ativo=True
    )
    db_session.add(paciente)
    db_session.flush()

    rascunho_base = (
        "S: Paciente relatou melhora no sono durante a semana.\n"
        "O: Apresentou-se calmo durante a sessão.\n"
        "A: Sem dados registrados nesta sessão.\n"
        "P: Manter rotina de higiene do sono."
    )

    ev_identica = EvolucaoClinica(
        paciente_id=paciente.id,
        anotacoes_brutas=security.encrypt_text("Anotações 1"),
        rascunho_ia=security.encrypt_text(rascunho_base),
        formato_documento="SOAP",
        status_documento="Rascunho",
    )
    ev_parcial = EvolucaoClinica(
        paciente_id=paciente.id,
        anotacoes_brutas=security.encrypt_text("Anotações 2"),
        rascunho_ia=security.encrypt_text(rascunho_base),
        formato_documento="SOAP",
        status_documento="Rascunho",
    )
    ev_manual = EvolucaoClinica(
        paciente_id=paciente.id,
        anotacoes_brutas=security.encrypt_text("Anotações 3"),
        rascunho_ia=None,
        formato_documento="SOAP",
        status_documento="Erro IA",
    )
    db_session.add_all([ev_identica, ev_parcial, ev_manual])
    db_session.flush()

    # 1. Texto idêntico ao rascunho_ia -> taxa_edicao_ia == 0.0
    resp_identica = client.patch(
        f"/evolucoes/{ev_identica.id}/finalizar",
        json={"texto_final": f"  {rascunho_base}  "},
    )
    assert resp_identica.status_code == 200
    assert resp_identica.json()["taxa_edicao_ia"] == 0.0

    # 2. Edição parcial do rascunho -> 0.0 < taxa_edicao_ia < 100.0
    texto_editado = rascunho_base.replace(
        "Manter rotina de higiene do sono.",
        "Iniciar registro diário de sono e retornar na próxima semana.",
    )
    resp_parcial = client.patch(
        f"/evolucoes/{ev_parcial.id}/finalizar",
        json={"texto_final": texto_editado},
    )
    assert resp_parcial.status_code == 200
    taxa_parcial = resp_parcial.json()["taxa_edicao_ia"]
    assert taxa_parcial is not None
    assert 0.0 < taxa_parcial < 100.0

    # 3. Finalização manual sem rascunho_ia (ex.: após Erro IA) -> taxa_edicao_ia is None
    resp_manual = client.patch(
        f"/evolucoes/{ev_manual.id}/finalizar",
        json={"texto_final": "Evolução redigida manualmente pelo profissional."},
    )
    assert resp_manual.status_code == 200
    assert resp_manual.json()["taxa_edicao_ia"] is None


def test_exportar_evolucao_pdf_finalizada_com_retificacao_unicode_bloqueios_e_idor(
    client, usuario_teste, db_session
):
    outro_usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dr. Outro PDF",
        email=f"pdf_outro_{uuid.uuid4().hex[:8]}@cognia.com",
        senha_hash="hash_falso",
        ativo=True,
    )
    db_session.add(outro_usuario)
    db_session.flush()

    meu_paciente = Paciente(
        usuario_id=usuario_teste.id,
        nome_completo="João Conceição — Acentuação",
        ativo=True,
    )
    paciente_outro = Paciente(
        usuario_id=outro_usuario.id,
        nome_completo="Paciente Alheio PDF",
        ativo=True,
    )
    db_session.add_all([meu_paciente, paciente_outro])
    db_session.flush()

    ev_finalizada = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        anotacoes_brutas=security.encrypt_text("Nota original"),
        texto_final=security.encrypt_text(
            "Sessão clínica — avaliação: á, é, í, ó, ú, ã, õ, ç, â, ê, ô.\n"
            "Paciente relatou “melhora significativa”… seguiremos acompanhando."
        ),
        formato_documento="SOAP",
        status_documento="Finalizado",
        created_at=datetime(2026, 12, 1, 10, 0, tzinfo=UTC),
        finalizado_em=datetime(2026, 12, 1, 10, 45, tzinfo=UTC),
    )
    ev_rascunho = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        anotacoes_brutas=security.encrypt_text("Rascunho"),
        formato_documento="SOAP",
        status_documento="Rascunho",
    )
    ev_processando = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        anotacoes_brutas=security.encrypt_text("Processando"),
        formato_documento="SOAP",
        status_documento="Processando",
    )
    ev_alheia = EvolucaoClinica(
        paciente_id=paciente_outro.id,
        anotacoes_brutas=security.encrypt_text("Alheia"),
        texto_final=security.encrypt_text("Finalizada alheia"),
        formato_documento="SOAP",
        status_documento="Finalizado",
        finalizado_em=datetime(2026, 12, 1, 11, 0, tzinfo=UTC),
    )
    db_session.add_all([ev_finalizada, ev_rascunho, ev_processando, ev_alheia])
    db_session.flush()

    retificacao = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        evolucao_retificada_id=ev_finalizada.id,
        anotacoes_brutas=security.encrypt_text("Correção de horário — ajuste fino"),
        texto_final=security.encrypt_text(
            "Adendo clínico com “aspas curvas” e acentuação completa: coração, pão, ênfase."
        ),
        formato_documento="SOAP",
        status_documento="Finalizado",
        created_at=datetime(2026, 12, 2, 9, 0, tzinfo=UTC),
        finalizado_em=datetime(2026, 12, 2, 9, 0, tzinfo=UTC),
    )
    db_session.add(retificacao)
    db_session.flush()

    # 1. Evolução finalizada com retificação e caracteres especiais -> 200 PDF válido + auditoria
    resp_ok = client.get(f"/evolucoes/{ev_finalizada.id}/pdf")
    assert resp_ok.status_code == 200
    assert resp_ok.headers["content-type"].startswith("application/pdf")
    assert f"evolucao-{ev_finalizada.id}.pdf" in resp_ok.headers["content-disposition"]
    assert resp_ok.content.startswith(b"%PDF")

    log = (
        db_session.query(AuditoriaLog)
        .filter(
            AuditoriaLog.acao == "EXPORTAR_EVOLUCAO_PDF",
            AuditoriaLog.registro_id == str(ev_finalizada.id),
            AuditoriaLog.usuario_id == usuario_teste.id,
        )
        .first()
    )
    assert log is not None

    # 2. Evolução em Rascunho ou Processando -> 409
    assert client.get(f"/evolucoes/{ev_rascunho.id}/pdf").status_code == 409
    assert client.get(f"/evolucoes/{ev_processando.id}/pdf").status_code == 409

    # 3. Evolução de outro usuário -> 404 (IDOR)
    assert client.get(f"/evolucoes/{ev_alheia.id}/pdf").status_code == 404


def test_pdf_formata_data_hora_utc_para_fuso_sao_paulo(monkeypatch):
    monkeypatch.delenv("APP_TIMEZONE", raising=False)

    dt_utc = datetime(2026, 12, 3, 21, 45, 0, tzinfo=UTC)
    assert _formatar_data_hora(dt_utc) == "03/12/2026 18:45"

    # Datetime naive deve ser assumido como UTC e convertido para America/Sao_Paulo
    dt_naive = datetime(2026, 12, 3, 21, 45, 0)
    assert _formatar_data_hora(dt_naive) == "03/12/2026 18:45"

    assert _formatar_data_hora(None) == "-"


def test_criar_evolucoes_ficha_clinica_e_infantil_aba(
    client, usuario_teste, monkeypatch
):
    paciente_id = _criar_paciente_auxiliar(client, usuario_teste)

    formatos_recebidos: list[str] = []

    def fake_processar_evolucao(*args, **kwargs):
        formato = kwargs.get("formato") or args[1]
        formatos_recebidos.append(formato)
        return f"Rascunho gerado no formato {formato}."

    monkeypatch.setattr(
        "app.services.evolucao_background.processar_evolucao_clinica",
        fake_processar_evolucao,
    )

    for formato in ("FICHA_CLINICA", "INFANTIL_ABA"):
        resp = client.post(
            "/evolucoes/",
            json={
                "paciente_id": paciente_id,
                "anotacoes_brutas": f"Anotações de teste para {formato}.",
                "formato_documento": formato,
            },
        )
        assert resp.status_code == 200
        dados = resp.json()
        assert dados["formato_documento"] == formato

        resp_get = client.get(f"/evolucoes/{dados['id']}")
        assert resp_get.status_code == 200
        assert resp_get.json()["status_documento"] == "Rascunho"
        assert (
            resp_get.json()["rascunho_ia"] == f"Rascunho gerado no formato {formato}."
        )

    assert formatos_recebidos == ["FICHA_CLINICA", "INFANTIL_ABA"]


def test_pdf_rotulos_legiveis_por_formato():
    assert _formatar_rotulo_formato("SOAP") == "SOAP"
    assert _formatar_rotulo_formato("DAP") == "DAP"
    assert _formatar_rotulo_formato("LIVRE") == "Livre"
    assert _formatar_rotulo_formato("FICHA_CLINICA") == "Ficha Clínica"
    assert _formatar_rotulo_formato("INFANTIL_ABA") == "Infantil / ABA"


def test_criar_evolucao_infantil_aba_com_campos_estruturados_e_prompt(
    client, usuario_teste, db_session, monkeypatch
):
    paciente_id = _criar_paciente_auxiliar(client, usuario_teste)
    prompts_capturados: list[str] = []

    class FakeProvider:
        def gerar_texto(self, prompt: str, modelo: str = "qwen2.5:3b") -> str:
            prompts_capturados.append(prompt)
            return "Rascunho ABA estruturado."

    monkeypatch.setattr("app.ai.service._default_provider", FakeProvider())

    resp = client.post(
        "/evolucoes/",
        json={
            "paciente_id": paciente_id,
            "formato_documento": "INFANTIL_ABA",
            "objetivos_sessao": "Controle inibitório e espera de turno",
            "recursos_utilizados": "Lança Fichas e cartões visuais",
            "rotina_sessao": {
                "agua": "Sim",
                "lanche": "Não",
                "banheiro": "Não informado",
            },
            "anotacoes_brutas": "Criança manteve boa atenção na atividade com mediação verbal.",
        },
    )
    assert resp.status_code == 200
    dados = resp.json()
    assert dados["objetivos_sessao"] == "Controle inibitório e espera de turno"
    assert dados["recursos_utilizados"] == "Lança Fichas e cartões visuais"
    assert dados["rotina_sessao"] == {
        "agua": "Sim",
        "lanche": "Não",
        "banheiro": "Não informado",
    }

    # Verifica que o prompt gerado recebeu os campos estruturados
    assert len(prompts_capturados) == 1
    prompt = prompts_capturados[0]
    assert "Controle inibitório e espera de turno" in prompt
    assert "Lança Fichas e cartões visuais" in prompt
    assert "Água: Sim | Lanche: Não | Banheiro: Não informado" in prompt

    # Verifica criptografia em repouso no banco
    db_session.expire_all()
    ev_db = (
        db_session.query(EvolucaoClinica)
        .filter(EvolucaoClinica.id == uuid.UUID(dados["id"]))
        .first()
    )
    assert ev_db is not None
    assert ev_db.objetivos_sessao != "Controle inibitório e espera de turno"
    assert (
        security.decrypt_text(ev_db.objetivos_sessao)
        == "Controle inibitório e espera de turno"
    )
    assert ev_db.recursos_utilizados != "Lança Fichas e cartões visuais"
    assert (
        security.decrypt_text(ev_db.recursos_utilizados)
        == "Lança Fichas e cartões visuais"
    )


def test_exportar_pdf_com_dados_cfp_profissional_e_paciente(
    client, usuario_teste, db_session
):
    usuario_teste.crp = "CRP 01/12345"
    usuario_teste.area_atuacao = "Psicologia Clínica — ABA"
    db_session.flush()

    paciente = Paciente(
        usuario_id=usuario_teste.id,
        nome_completo="Pedro Henrique Júnior",
        data_nascimento=date(2017, 8, 22),
        documento_identificacao=security.encrypt_text("123.456.789-00"),
        responsavel_legal="Cláudia Mendes — Mãe",
        ativo=True,
    )
    db_session.add(paciente)
    db_session.flush()

    ev = EvolucaoClinica(
        paciente_id=paciente.id,
        anotacoes_brutas=security.encrypt_text("Anotações da sessão ABA."),
        texto_final=security.encrypt_text(
            "Objetivos da sessão: Controle inibitório.\n"
            "Recursos utilizados: Jogo Lança Fichas.\n"
            "Evolução: A criança apresentou-se engajada durante a sessão.\n"
            "Conclusão: Objetivos alcançados.\n"
            "Água: Sim\nLanche: Não\nBanheiro: Não informado"
        ),
        formato_documento="INFANTIL_ABA",
        status_documento="Finalizado",
        created_at=datetime(2026, 12, 3, 14, 0, tzinfo=UTC),
        finalizado_em=datetime(2026, 12, 3, 14, 45, tzinfo=UTC),
    )
    db_session.add(ev)
    db_session.flush()

    resp = client.get(f"/evolucoes/{ev.id}/pdf")
    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("application/pdf")
    assert resp.content.startswith(b"%PDF")

    log = (
        db_session.query(AuditoriaLog)
        .filter(
            AuditoriaLog.acao == "EXPORTAR_EVOLUCAO_PDF",
            AuditoriaLog.registro_id == str(ev.id),
            AuditoriaLog.usuario_id == usuario_teste.id,
        )
        .first()
    )
    assert log is not None


def test_gerar_pdf_evolucao_multipagina_com_unicode_e_campos_cfp():
    paragrafo_longo = (
        "O paciente apresentou evolução consistente ao longo das sessões, "
        "mantendo engajamento e participação ativa — sem intercorrências clínicas "
        "relevantes, conforme registrado com “fidelidade” e atenção técnica…\n\n"
    )
    texto_multipagina = paragrafo_longo * 35

    pdf_bytes = gerar_pdf_evolucao(
        evolucao_id=uuid.uuid4(),
        profissional_nome="Dra. Helena Conceição — Psicóloga",
        profissional_crp="CRP 06/98765",
        profissional_area_atuacao="Psicologia Clínica & Neuropsicologia — Infância",
        paciente_nome="João Vítor Álvares",
        paciente_data_nascimento=date(2016, 4, 10),
        paciente_documento="RG 12.345.678-9 — SSP/DF",
        paciente_responsavel_legal="Patrícia Álvares (Mãe — responsável legal)",
        formato_documento="FICHA_CLINICA",
        criado_em=datetime(2026, 12, 3, 15, 0, tzinfo=UTC),
        finalizado_em=datetime(2026, 12, 3, 15, 30, tzinfo=UTC),
        texto_final=texto_multipagina,
    )

    assert pdf_bytes.startswith(b"%PDF")
    # Garante que o documento foi efetivamente renderizado em 2 ou mais páginas
    assert pdf_bytes.count(b"/Type /Page\n") + pdf_bytes.count(b"/Type /Page ") >= 2


def test_excluir_evolucao_rascunho_erro_bloqueios_e_idor(
    client, usuario_teste, db_session
):
    meu_paciente = Paciente(
        usuario_id=usuario_teste.id,
        nome_completo="Paciente Exclusão Evolução",
        ativo=True,
    )
    outro_usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dr. Outro Exclusão",
        email=f"outro_del_ev_{uuid.uuid4().hex[:8]}@cognia.com",
        senha_hash="hash",
        ativo=True,
    )
    db_session.add_all([meu_paciente, outro_usuario])
    db_session.flush()

    paciente_outro = Paciente(
        usuario_id=outro_usuario.id,
        nome_completo="Paciente Alheio",
        ativo=True,
    )
    db_session.add(paciente_outro)
    db_session.flush()

    ev_rascunho = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        anotacoes_brutas=security.encrypt_text("Rascunho"),
        rascunho_ia=security.encrypt_text("Texto rascunho"),
        formato_documento="SOAP",
        status_documento="Rascunho",
    )
    ev_erro = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        anotacoes_brutas=security.encrypt_text("Erro IA"),
        formato_documento="DAP",
        status_documento="Erro IA",
    )
    ev_finalizada = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        anotacoes_brutas=security.encrypt_text("Finalizada"),
        texto_final=security.encrypt_text("Texto final"),
        formato_documento="SOAP",
        status_documento="Finalizado",
        finalizado_em=datetime(2026, 12, 3, 12, 0, tzinfo=UTC),
    )
    ev_processando = EvolucaoClinica(
        paciente_id=meu_paciente.id,
        anotacoes_brutas=security.encrypt_text("Processando"),
        formato_documento="SOAP",
        status_documento="Processando",
    )
    ev_alheia = EvolucaoClinica(
        paciente_id=paciente_outro.id,
        anotacoes_brutas=security.encrypt_text("Alheia"),
        formato_documento="SOAP",
        status_documento="Rascunho",
    )
    db_session.add_all([ev_rascunho, ev_erro, ev_finalizada, ev_processando, ev_alheia])
    db_session.flush()

    # 1. Rascunho -> 204 + auditoria
    resp_rasc = client.delete(f"/evolucoes/{ev_rascunho.id}")
    assert resp_rasc.status_code == 204
    assert (
        db_session.query(EvolucaoClinica)
        .filter(EvolucaoClinica.id == ev_rascunho.id)
        .first()
        is None
    )
    log = (
        db_session.query(AuditoriaLog)
        .filter(
            AuditoriaLog.acao == "EXCLUIR_EVOLUCAO_RASCUNHO",
            AuditoriaLog.registro_id == str(ev_rascunho.id),
            AuditoriaLog.usuario_id == usuario_teste.id,
        )
        .first()
    )
    assert log is not None
    assert str(meu_paciente.id) in (log.detalhes or "")

    # 2. Erro IA -> 204
    resp_erro = client.delete(f"/evolucoes/{ev_erro.id}")
    assert resp_erro.status_code == 204

    # 3. Finalizado e Processando -> 409
    assert client.delete(f"/evolucoes/{ev_finalizada.id}").status_code == 409
    assert client.delete(f"/evolucoes/{ev_processando.id}").status_code == 409

    # 4. Evolução de outro usuário -> 404 (IDOR)
    assert client.delete(f"/evolucoes/{ev_alheia.id}").status_code == 404
