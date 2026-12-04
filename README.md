# CognIA

Sistema de gestão clínica e prontuário assistido por IA local para profissionais de psicologia. O repositório é organizado como monorepo com API REST em FastAPI (Python) e interface web em Next.js (TypeScript), adequado às diretrizes da Resolução CFP nº 01/2009, Resolução CFP nº 06/2019, Manual Orientativo CFP 2025 e LGPD.

## Funcionalidades implementadas

- **Autenticação e perfil profissional (`/perfil`):** cadastro (`POST /usuarios/`), login com JWT (`POST /login`), recuperação de senha de uso único (`POST /esqueci-senha` e `POST /redefinir-senha`), página dedicada de perfil profissional para edição de nome, registro no conselho (`CRP`) e área de atuação (`GET/PATCH /usuarios/me`), prévia em tempo real do bloco de assinatura dos PDFs e alteração de senha autenticada (`POST /usuarios/me/alterar-senha`).
- **Gestão de pacientes e prontuário:** cadastro com dados mínimos opcionais conforme o CFP (`data_nascimento`, `documento_identificacao` criptografado, `responsavel_legal` para menores e `registro_encerramento` criptografado), listagem com busca parcial case-insensitive, filtro de ativos/todos, edição parcial (`PATCH`), inativação/reativação e **exclusão híbrida** (`DELETE /pacientes/{id}` bloqueia com `409` prontuários que possuem evoluções assinadas por guarda legal, permitindo exclusão permanente apenas quando não há documentos finalizados).
- **Agenda clínica:** criação, listagem em timeline agrupada por dia com filtros por status, paciente e intervalo de datas, prevenção de sobreposição de horários no PostgreSQL (`EXCLUDE USING gist`), atualização rápida de status/horários e observações criptografadas.
- **Evoluções clínicas assistidas por IA local:** criação assíncrona via `BackgroundTasks` (resposta imediata em `Processando` e polling no frontend) usando Ollama (`qwen2.5:3b`, `temperature: 0.1`, `repeat_penalty: 1.18`), com revisão clínica obrigatória antes da assinatura, pós-processamento determinístico de seções/rotina e cálculo da taxa de edição da IA (`taxa_edicao_ia`).
  - **5 formatos clínicos:** `SOAP`, `DAP`, `LIVRE` (síntese concisa em texto corrido), `FICHA_CLINICA` (6 seções estruturadas em parágrafos) e `INFANTIL_ABA` (objetivos, recursos, evolução, conclusão e rotina `Água`/`Lanche`/`Banheiro`).
  - **Campos estruturados opcionais por sessão:** `objetivos_sessao` (qualquer formato), `recursos_utilizados` e `rotina_sessao` (`INFANTIL_ABA`), persistidos no banco, injetados no prompt e exibidos no bloco de referência durante a revisão.
  - **Ciclo de vida e PDF formal CFP:** exclusão segura de rascunhos/erros de IA (`DELETE /evolucoes/{id}`, bloqueada em `Finalizado` e `Processando`), finalização imutável com carimbo temporal, trilha cronológica de retificações vinculadas e exportação em PDF A4 (`GET /evolucoes/{id}/pdf`) com identificação completa do paciente e do profissional (`CRP` e área de atuação), datas convertidas para `APP_TIMEZONE`, numeração fracionada (`Página X/Y`), espaço de rubrica em documentos multipágina, nota de sigilo e bloco formal de assinatura/carimbo.
- **Painel de pendências e métricas (`/painel`):** resumo por período (`GET /relatorios/resumo`) com sessões concluídas sem evolução finalizada, evoluções em aberto (`Rascunho` / `Erro IA`), distribuição por formato, resumo da agenda, taxa de comparecimento e média de edição da IA.
- **Interface e temas:** CognIA Design System v1.0 com tokens CSS para temas **Claro**, **Escuro** e **Sistema** (`next-themes`), tipografia `Plus Jakarta Sans` + `Inter`, layout split nas telas de autenticação e menus contextuais para prevenção de cliques acidentais em ações destrutivas.
- **Infraestrutura e observabilidade:** endpoint `GET /health`, logs estruturados no processamento em background e trilha de auditoria em `auditoria_logs`.

## Arquitetura e stack tecnológica

```text
cognia/
├── backend/                  # API REST FastAPI
│   ├── alembic/              # Migrações PostgreSQL
│   ├── app/
│   │   ├── ai/               # Estratégias CFP (5 formatos), pós-processamento e provedor Ollama
│   │   ├── routers/          # auth, pacientes, agendamentos, evolucoes, relatorios
│   │   ├── services/         # Worker em background, geração de PDF (fpdf2) e envio de e-mail
│   │   ├── dependencies.py   # Autenticação JWT e auditoria
│   │   ├── models.py         # Modelos SQLAlchemy e constraints de integridade
│   │   ├── schemas.py        # Contratos Pydantic
│   │   ├── security.py       # Argon2, JWT, tokens de reset e criptografia Fernet
│   │   └── serializers.py    # Descriptografia centralizada para respostas da API
│   └── tests/                # Suíte Pytest transacional (82 testes) com rollback automático
├── frontend/                 # Interface web Next.js 16 (App Router)
│   └── src/
│       ├── app/              # Rotas públicas (/login, /cadastro, /esqueci-senha, /redefinir-senha) e grupo autenticado (app)
│       ├── components/       # AppShell, AuthLayout, CogniaLogo, ThemeToggle, UI e telas cliente
│       ├── contexts/         # AuthContext (sessão e perfil sincronizado)
│       ├── lib/              # Cliente HTTP (api.ts) e rótulos de formatos (formatos.ts)
│       ├── services/         # Camada de integração com a API REST
│       └── types/            # Contratos TypeScript alinhados aos schemas do backend
├── .github/workflows/        # Pipelines de CI para backend e frontend
└── docker-compose.yml        # Orquestração unificada (PostgreSQL + Backend + Frontend)
```

- **Backend:** Python 3.14, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 16 (`btree_gist`), `psycopg`, `fpdf2`, `tzdata`, `cryptography` (Fernet), `passlib` (Argon2), `python-jose` (JWT), Ruff e Pytest.
- **IA Local:** Ollama executando `qwen2.5:3b` (`temperature: 0.1`, `top_p: 0.9`, `repeat_penalty: 1.18`) atrás da interface `AIProvider`, com prompts normativos CFP e pós-processamento determinístico.
- **Frontend:** Next.js 16 (App Router + Turbopack), React 19, TypeScript, Tailwind CSS v4, `next-themes`, Lucide React e shadcn com `@base-ui/react`.

## Principais endpoints da API e rotas do frontend

### API REST (`backend/`)

| Grupo | Endpoints |
| :--- | :--- |
| **Autenticação e perfil** | `POST /usuarios/`, `POST /login`, `GET /usuarios/me`, `PATCH /usuarios/me`, `POST /usuarios/me/alterar-senha`, `POST /esqueci-senha`, `POST /redefinir-senha` |
| **Pacientes** | `POST /pacientes/`, `GET /pacientes/`, `GET /pacientes/{id}`, `PATCH /pacientes/{id}`, `DELETE /pacientes/{id}` |
| **Agendamentos** | `POST /agendamentos/`, `GET /agendamentos/`, `PATCH /agendamentos/{id}` |
| **Evoluções** | `GET /pacientes/{id}/evolucoes`, `POST /evolucoes/`, `GET /evolucoes/{id}`, `PATCH /evolucoes/{id}/finalizar`, `POST /evolucoes/{id}/reprocessar`, `POST /evolucoes/{id}/retificar`, `GET /evolucoes/{id}/retificacoes`, `GET /evolucoes/{id}/pdf`, `DELETE /evolucoes/{id}` |
| **Relatórios e saúde** | `GET /relatorios/resumo`, `GET /health` |

### Rotas da interface (`frontend/`)

- **Públicas:** `/login`, `/cadastro`, `/esqueci-senha`, `/redefinir-senha`
- **Autenticadas (`AppShell`):** `/painel`, `/pacientes`, `/pacientes/[id]`, `/agendamentos`, `/evolucoes/[id]`, `/perfil`

## Decisões de segurança e integridade clínica

- **Autenticação JWT e isolamento contra IDOR:** o `usuario_id` nunca é aceito no payload de criação; todas as leituras, edições e exclusões filtram obrigatoriamente pelo `current_user.id` extraído do token JWT (`purpose: "access"`), retornando `404` para recursos inexistentes ou de outro profissional. No frontend, o armazenamento do JWT em `localStorage` é uma escolha do MVP; a migração para cookies `HttpOnly` com `SameSite` está prevista para endurecimento em produção.
- **Criptografia em repouso (Fernet):** `Paciente.documento_identificacao`, `queixa_principal`, `objetivos_terapeuticos`, `registro_encerramento`, `Agendamento.observacoes`, `EvolucaoClinica.anotacoes_brutas`, `objetivos_sessao`, `recursos_utilizados`, `rascunho_ia` e `texto_final` são criptografados antes da persistência no banco e descriptografados apenas na serialização.
- **Imutabilidade, retificação e guarda legal:** evoluções `Finalizado` não podem ser editadas, reprocessadas nem excluídas; correções geram novos registros imutáveis vinculados via `evolucao_retificada_id`. Pacientes com evoluções assinadas têm exclusão bloqueada (`409 Conflict`) em respeito à guarda legal (CFP / Lei 13.787/2018), devendo ser arquivados via inativação.
- **Integridade no banco de dados:** constraints `CHECK` para status, formatos (`SOAP`, `DAP`, `LIVRE`, `FICHA_CLINICA`, `INFANTIL_ABA`) e janela de horário (`chk_horario_valido`), `UNIQUE` para impedir múltiplas evoluções no mesmo agendamento e `EXCLUDE USING gist` para prevenir conflitos de horário.
- **Recuperação de senha de uso único:** `POST /esqueci-senha` responde sempre com mensagem genérica (anti-enumeração). O token JWT de redefinição expira em 15 minutos e embute um fingerprint SHA-256 curto do `senha_hash` atual, invalidando-se automaticamente após a troca da senha.
- **Auditoria:** eventos sensíveis (`CRIAR_PACIENTE`, `VISUALIZAR_PACIENTE`, `ATUALIZAR_PACIENTE`, `EXCLUIR_PACIENTE`, `CRIAR_AGENDAMENTO`, `ATUALIZAR_AGENDAMENTO`, `CRIAR_EVOLUCAO`, `VISUALIZAR_EVOLUCAO`, `FINALIZAR_EVOLUCAO`, `RETIFICAR_EVOLUCAO`, `EXCLUIR_EVOLUCAO_RASCUNHO`, `EXPORTAR_EVOLUCAO_PDF`, `ATUALIZAR_PERFIL`, `ALTERAR_SENHA`, `SOLICITAR_REDEFINICAO_SENHA` e `REDEFINIR_SENHA`) são gravados em `auditoria_logs`.

## Variáveis de ambiente (`.env.example`)

| Variável | Finalidade | Padrão no `.env.example` |
| :--- | :--- | :--- |
| `DB_USER`, `DB_PASS`, `DB_NAME`, `DB_PORT` | Credenciais e porta do PostgreSQL no Compose | `cognia`, `cognia_dev_password`, `cognia_db`, `5432` |
| `SECRET_KEY` | Assinatura de tokens JWT | Gerar com `secrets.token_urlsafe(32)` |
| `ENCRYPTION_KEY` | Chave Fernet para dados clínicos sensíveis | Gerar com `Fernet.generate_key().decode()` |
| `CORS_ORIGINS`, `FRONTEND_URL`, `NEXT_PUBLIC_API_URL` | Integração HTTP e CORS entre frontend e backend | `http://localhost:3000` / `http://localhost:8000` |
| `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | Endereço do servidor Ollama e modelo local | `http://host.docker.internal:11434`, `qwen2.5:3b` |
| `APP_TIMEZONE` | Fuso horário IANA usado na formatação de datas dos PDFs | `America/Sao_Paulo` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Envio opcional de e-mail para reset de senha (quando vazio, o link sai nos logs do backend) | `SMTP_PORT=587`, `no-reply@cognia.local` |

## Pré-requisitos

- **Docker** e **Docker Compose** (execução containerizada), ou **Python 3.14** + **Node.js 22** (execução local).
- **Ollama** instalado no host com o modelo `qwen2.5:3b` baixado:

```bash
ollama pull qwen2.5:3b
ollama serve
```

## Como executar com Docker Compose

1. Crie o arquivo `.env` na raiz a partir do exemplo e preencha `SECRET_KEY` e `ENCRYPTION_KEY`:

```bash
cp .env.example .env
```

2. Suba o banco de dados, o backend (que executa `alembic upgrade head` automaticamente) e o frontend:

```bash
docker compose up --build
```

3. Endpoints locais:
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

- **Conflito na porta `5432`:** caso já exista outro PostgreSQL rodando no host, defina `DB_PORT=5435` no `.env` da raiz.

## Como executar localmente em modo desenvolvimento

### 1. Banco de dados (PostgreSQL)

Na raiz do repositório, suba apenas o serviço `db`:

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

Os testes (82 casos cobrindo autenticação, perfil, pacientes, agenda, evoluções, prompts CFP, pós-processamento, PDF e relatórios) usam transações com `SAVEPOINT` no PostgreSQL e rollback automático ao final de cada teste.

### Frontend (`frontend/`)

```bash
cd frontend
npx tsc --noEmit
npm run lint
NEXT_PUBLIC_API_URL=http://localhost:8000 npm run build
```

### GitHub Actions

- `.github/workflows/backend-tests.yml`: sobe PostgreSQL 16 em serviço, valida lint e formatação com Ruff, aplica as migrações Alembic em banco zerado e executa toda a suíte Pytest.
- `.github/workflows/frontend-ci.yml`: instala dependências via `npm ci` (Node 22), verifica tipagem TypeScript (`tsc --noEmit`), roda ESLint (`npm run lint`) e gera o build de produção do Next.js (`npm run build`).
