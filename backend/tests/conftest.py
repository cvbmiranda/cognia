import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.database import engine, get_db
from app.dependencies import get_current_user
from app.main import app
from app.models import Usuario
from app.services import evolucao_background


@pytest.fixture()
def db_session(monkeypatch):
    # Abre uma conexão real com o PostgreSQL e inicia uma transação "externa"
    connection = engine.connect()
    transaction = connection.begin()

    # Cria uma sessão ligada a essa conexão usando SAVEPOINT (SQLAlchemy 2.0+).
    # Assim, quando sua rota chamar db.commit(), ela só confirma o savepoint interno,
    # e o rollback no final continua desfazendo tudo sem sujar o banco.
    TestingSessionLocal = sessionmaker(
        bind=connection,
        autocommit=False,
        autoflush=False,
        join_transaction_mode="create_savepoint",
    )
    # Garante que tarefas em background usem a mesma transação temporária do teste
    monkeypatch.setattr(evolucao_background, "SessionLocal", TestingSessionLocal)
    session = TestingSessionLocal()

    try:
        yield session
    finally:
        # Fecha a sessão e desfaz todas as inserções feitas durante o teste
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture()
def usuario_teste(db_session):
    # Cria um usuário real dentro da transação temporária.
    # Isso satisfaz a ForeignKey da tabela pacientes sem depender de dados pré-existentes.
    usuario = Usuario(
        id=uuid.uuid4(),
        nome="Dr. Teste Automatizado",
        email=f"teste_{uuid.uuid4().hex[:8]}@cognia.com",
        senha_hash="hash_falso_para_teste",
        ativo=True,
    )
    db_session.add(usuario)
    db_session.flush()  # Envia o INSERT na transação atual para o ID já existir como FK
    return usuario


@pytest.fixture()
def client(db_session, usuario_teste):
    # Faz a API usar a nossa sessão temporária no lugar da conexão padrão
    def override_get_db():
        db_session.expire_all()
        yield db_session

    # Faz a API achar que o usuario_teste está logado via JWT
    def override_get_current_user():
        return usuario_teste

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_current_user] = override_get_current_user

    with TestClient(app) as test_client:
        yield test_client

    # Limpa as substituições no fim de cada teste para não vazar estado
    app.dependency_overrides.clear()


@pytest.fixture()
def client_sem_auth(db_session):
    # Sobrescreve APENAS o banco para manter o rollback automático.
    # Não sobrescrevemos get_current_user para testar a segurança JWT real.
    def override_get_db():
        db_session.expire_all()
        yield db_session

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as test_client:
        yield test_client

    # Limpa o override no fim do teste para não afetar outros testes
    app.dependency_overrides.clear()
