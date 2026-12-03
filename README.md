# CognIA

Sistema de gestão clínica e prontuário assistido por IA local para profissionais de psicologia. O projeto é estruturado como monorepo com backend em FastAPI (Python) e frontend em Next.js (TypeScript).

## Funcionalidades implementadas

- **Autenticação e contas profissionais:** cadastro (`POST /usuarios/`), login com JWT (`POST /login`) e recuperação de senha de uso único (`POST /esqueci-senha` e `POST /redefinir-senha`).
- **Gestão de pacientes:** cadastro, listagem com busca parcial case-insensitive, filtro de ativos/inativos, visualização de prontuário, edição parcial (`PATCH`) e inativação/reativação.
- **Agenda clínica:** criação, listagem cronológica com filtros por status, paciente e intervalo de datas, prevenção de sobreposição de horários no PostgreSQL (`EXCLUDE USING gist`), atualização rápida de status/horários e observações criptografadas.
- **Evoluções clínicas assistidas por IA local:** criação assíncrona via `BackgroundTasks` (resposta imediata com status `Processando` e polling no frontend), suporte aos formatos `SOAP`, `DAP` e `LIVRE` via Ollama (`qwen2.5:3b`), reprocessamento em caso de falha ou troca de formato, finalização imutável com assinatura temporal e emissão/listagem de retificações vinculadas.
- **Infraestrutura e observabilidade:** endpoint `GET /health`, logs estruturados com traceback no processamento em background e registro de auditoria (`auditoria_logs`).

## Arquitetura e stack tecnológica

```text
cognia/
├── backend/                  # API REST FastAPI
│   ├── alembic/              # Migrações de banco de dados (PostgreSQL)
│   ├── app/
│   │   ├── ai/               # Estratégias de prompt (SOAP/DAP/LIVRE) e cliente Ollama
│   │   ├── routers/          # auth, pacientes, agendamentos, evolucoes
│   │   ├── services/         # Processamento em background e envio de e-mail
│   │   ├── dependencies.py   # Autenticação JWT e auditoria
│   │   ├── models.py         # Modelos SQLAlchemy e constraints de integridade
│   │   ├── schemas.py        # Contratos Pydantic
│   │   ├── security.py       # Argon2, JWT, tokens de reset e criptografia Fernet
│   │   └── serializers.py    # Descriptografia centralizada para respostas da API
│   └── tests/                # Suíte Pytest transacional com rollback automático
├── frontend/                 # Interface web Next.js 16 (App Router)
│   └── src/
│       ├── app/              # Rotas públicas (/login, /cadastro, /esqueci-senha, /redefinir-senha) e grupo autenticado (app)
│       ├── components/       # UI (shadcn/@base-ui/react), AppShell, ProtectedRoute e seções clínicas
│       ├── contexts/         # AuthContext
│       ├── lib/              # Cliente HTTP padronizado (api.ts)
│       ├── services/         # Camada de integração com a API REST
│       └── types/            # Contratos TypeScript alinhados aos schemas do backend
├── .github/workflows/        # Pipelines de CI para backend e frontend
└── docker-compose.yml        # Orquestração unificada (PostgreSQL + Backend + Frontend)
```

- **Backend:** Python 3.14, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 16 (`btree_gist`), `psycopg`, `cryptography` (Fernet), `passlib` (Argon2), `python-jose` (JWT), Ruff e Pytest.
- **IA Local:** Ollama executando `qwen2.5:3b` com `temperature: 0.1` e prompts restritivos contra alucinação, inversão de sentido e duplicação entre seções.
- **Frontend:** Next.js 16 (App Router + Turbopack), React 19, TypeScript, Tailwind CSS v4, Lucide React e shadcn com `@base-ui/react`.

## Decisões de segurança e integridade clínica

- **Autenticação JWT e proteção contra IDOR:** o `usuario_id` nunca é aceito no payload de criação; todas as leituras, edições e ações filtram obrigatoriamente pelo `current_user.id` extraído do token JWT (`purpose: "access"`), retornando `404` para recursos inexistentes ou pertencentes a outro profissional. No frontend, o armazenamento do JWT em `localStorage` é uma decisão consciente do MVP; a migração para cookies `HttpOnly` com `SameSite` está prevista no roadmap para endurecimento em produção.
- **Criptografia em repouso (Fernet):** `Paciente.queixa_principal`, `Paciente.objetivos_terapeuticos`, `Agendamento.observacoes`, `EvolucaoClinica.anotacoes_brutas`, `rascunho_ia` e `texto_final` são criptografados antes da persistência no banco e descriptografados apenas na serialização da resposta.
- **Imutabilidade e retificação de prontuário:** evoluções com status `Finalizado` não podem ser editadas nem reprocessadas. Correções ou adendos geram novos registros imutáveis vinculados via `evolucao_retificada_id`, preservando integralmente o documento original.
- **Integridade no banco de dados:** constraints `CHECK` para status, formatos e janela de horário (`chk_horario_valido`), `UNIQUE` para evitar mais de uma evolução vinculada ao mesmo agendamento e `EXCLUDE USING gist` para impedir conflitos de horário na agenda.
- **Recuperação de senha de uso único:** `POST /esqueci-senha` responde sempre com a mesma mensagem genérica (anti-enumeração). O token JWT de redefinição expira em 15 minutos e carrega um fingerprint SHA-256 curto do `senha_hash` atual — ao trocar a senha, o token é invalidado automaticamente sem tabela extra.
- **Auditoria:** operações e acessos sensíveis (`CRIAR_PACIENTE`, `VISUALIZAR_PACIENTE`, `ATUALIZAR_PACIENTE`, `CRIAR_AGENDAMENTO`, `ATUALIZAR_AGENDAMENTO`, `CRIAR_EVOLUCAO`, `VISUALIZAR_EVOLUCAO`, `FINALIZAR_EVOLUCAO`, `RETIFICAR_EVOLUCAO`, `SOLICITAR_REDEFINICAO_SENHA` e `REDEFINIR_SENHA`) são gravados em `auditoria_logs`.

## Pré-requisitos

- **Docker** e **Docker Compose** (para execução containerizada), ou **Python 3.14** + **Node.js 22** (para execução local).
- **Ollama** instalado no host com o modelo `qwen2.5:3b` baixado:

```bash
ollama pull qwen2.5:3b
ollama serve
```

> Em Linux com Docker, garanta que o Ollama esteja acessível a partir do container (por exemplo, iniciando com `OLLAMA_HOST=0.0.0.0:11434 ollama serve`).

## Como executar com Docker Compose

1. Crie o arquivo `.env` na raiz a partir do exemplo e ajuste as chaves se necessário:

```bash
cp .env.example .env
```

2. Suba o banco de dados, o backend (que executa `alembic upgrade head` automaticamente) e o frontend com um único comando:

```bash
docker compose up --build
```

3. Acesse os serviços:
   - Frontend: `http://localhost:3000`
   - Backend API: `http://localhost:8000`
   - Documentação OpenAPI (Swagger): `http://localhost:8000/docs`
   - Healthcheck: `http://localhost:8000/health`

### Notas para Linux (Ollama e porta 5432)

Em distribuições Linux (como Ubuntu), o serviço `ollama` escuta apenas em `127.0.0.1:11434` por padrão, o que impede o container `backend` de alcançá-lo via `host.docker.internal:11434`. Para liberar o acesso local ao container:

1. Edite o unit file do serviço:

```bash
sudo systemctl edit ollama.service
```

2. Adicione o bloco abaixo e salve:

```ini
[Service]
Environment="OLLAMA_HOST=0.0.0.0:11434"
```

3. Recarregue o systemd e reinicie o serviço:

```bash
sudo systemctl daemon-reload && sudo systemctl restart ollama
```

- **Firewall (`ufw`):** se o `ufw` estiver ativo, libere a faixa interna do Docker para a porta `11434`:

```bash
sudo ufw allow from 172.16.0.0/12 to any port 11434 proto tcp
```

- **Conflito na porta `5432`:** caso já exista outro PostgreSQL em execução no host, defina `DB_PORT=5435` no `.env` da raiz (ou ajuste o mapeamento externo da porta do serviço `db` em `docker-compose.yml`, por exemplo `"5435:5432"`).

## Como executar localmente em modo desenvolvimento

### 1. Banco de dados (PostgreSQL)

Na raiz do repositório, suba apenas o serviço de banco de dados do Compose unificado:

```bash
docker compose up -d db
```

### 2. Backend (FastAPI)

```bash
cd backend
cp .env.example .env
# Preencha DATABASE_URL, SECRET_KEY e ENCRYPTION_KEY no backend/.env

python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload
```

### 3. Frontend (Next.js)

```bash
cd frontend
cp .env.example .env
npm ci
npm run dev
```

## Testes automatizados e CI

### Backend (`backend/`)

```bash
cd backend
source venv/bin/activate
ruff check app tests
ruff format --check app tests
python -m pytest -v tests/
```

Os testes utilizam transações com `SAVEPOINT` no PostgreSQL e rollback automático ao final de cada teste, preservando o banco limpo.

### Frontend (`frontend/`)

```bash
cd frontend
npx tsc --noEmit
npm run lint
NEXT_PUBLIC_API_URL=http://localhost:8000 npm run build
```

### GitHub Actions

- `.github/workflows/backend-tests.yml`: sobe PostgreSQL 16 em serviço, valida lint e formatação com Ruff, aplica as migrações Alembic em banco zerado e executa toda a suíte Pytest.
- `.github/workflows/frontend-ci.yml`: instala dependências via `npm ci` (Node 22), verifica tipagem TypeScript, roda ESLint e gera o build de produção do Next.js.
