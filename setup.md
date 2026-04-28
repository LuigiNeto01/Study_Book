# Study Book — Setup

Guia para inicializar o projeto inteiro (Postgres + pgvector, codex-bridge, backend FastAPI, frontend Vite/React) via Docker Compose.

> Toda a stack roda em containers. Você não precisa instalar Python, Node ou Postgres na máquina — só Docker.

---

## 1. Pré-requisitos

| Ferramenta              | Versão mínima | Notas                                            |
|-------------------------|---------------|--------------------------------------------------|
| Docker Engine           | 24+           | Inclui o plugin `docker compose` v2              |
| Docker Compose v2       | 2.20+         | já vem no Docker Desktop / `docker compose` (sem hífen) |
| Git                     | qualquer      | Para clonar / atualizar o repositório            |
| Conta OpenAI            | —             | **Apenas** para a API key (uso só em embeddings) |

Conferir versões:
```bash
docker --version
docker compose version
```

---

## 2. Estrutura do projeto

```
Study_Book/
├── BackEnd/              # FastAPI + SQLAlchemy + pgvector
├── FrontEnd/             # Vite + React + Tailwind
├── codex-bridge/         # Broker local OAuth + chat (substitui OpenAI no chat)
├── docker-compose.yml
├── docker-compose.override.yml   # ativa hot reload do backend em dev
├── .env.example
└── setup.md              # este arquivo
```

Serviços que sobem:

| Serviço        | Container                  | Porta host | Descrição                     |
|----------------|----------------------------|------------|-------------------------------|
| `db`           | `study_book_db`            | 5432       | Postgres 16 + extensão `vector` |
| `codex-bridge` | `study_book_codex_bridge`  | 47831      | Broker OAuth/Chat             |
| `backend`      | `study_book_backend`       | 8000       | API FastAPI                   |
| `frontend`     | `study_book_frontend`      | 5173       | nginx servindo o build do Vite, com proxy `/api` para o backend |

Volumes persistentes:

| Volume               | Conteúdo                                |
|----------------------|------------------------------------------|
| `db_data`            | Dados do Postgres                        |
| `uploads_data`       | Arquivos enviados pelos usuários         |
| `codex_bridge_data`  | Sessão OAuth do codex-bridge             |

---

## 3. Configurar variáveis de ambiente

Na raiz do repositório:

```bash
cp .env.example .env
```

Abra o `.env` e preencha pelo menos:

```dotenv
# obrigatorio
JWT_SECRET=<uma string aleatoria longa, ex: openssl rand -hex 32>
OPENAI_API_KEY=sk-...           # usado SOMENTE para embeddings (RAG)

# opcional (defaults funcionam)
POSTGRES_PASSWORD=postgres
BACKEND_PORT=8000
FRONTEND_PORT=5173
CODEX_BRIDGE_PORT=47831
CODEX_BRIDGE_MODEL=gpt-5.4
CODEX_BRIDGE_REASONING_EFFORT=medium
VITE_API_URL=/api
```

Gerar um `JWT_SECRET` forte:
```bash
openssl rand -hex 32
```

> O `OPENAI_API_KEY` é usado **apenas** para gerar embeddings dos chunks dos arquivos (necessário para a busca por similaridade no `pgvector`). O chat das conversas vai pelo codex-bridge.

---

## 4. Subir a stack

Build + up em background:

```bash
docker compose up -d --build
```

Acompanhar logs (ctrl+c sai dos logs sem parar os containers):
```bash
docker compose logs -f
docker compose logs -f backend
docker compose logs -f codex-bridge
```

Verificar se subiu tudo:
```bash
docker compose ps
curl http://localhost:8000/health
curl http://localhost:47831/v1/health
```

A migração `BackEnd/migrations/001_init.sql` é aplicada automaticamente na **primeira** inicialização do volume `db_data` (via `docker-entrypoint-initdb.d` do Postgres).

---

## 5. Autenticar o codex-bridge (OAuth, uma vez)

O codex-bridge precisa de uma sessão OAuth ativa para responder os chats. A sessão fica persistida em volume Docker, então só é necessário fazer uma vez por máquina.

```bash
docker compose exec codex-bridge codex-bridge login
```

- O comando imprime uma URL no terminal.
- Abra essa URL no navegador e conclua o login.
- O callback automático fecha o fluxo no broker.

Confirme:
```bash
docker compose exec codex-bridge codex-bridge whoami
docker compose exec codex-bridge codex-bridge --json status
```

Para deslogar:
```bash
docker compose exec codex-bridge codex-bridge logout
# ou, para zerar do volume:
docker compose down
docker volume rm study_book_codex_bridge_data
```

---

## 6. Acessar a aplicação

| O quê                      | URL                                  |
|----------------------------|--------------------------------------|
| Frontend (SPA)             | http://localhost:5173                |
| Frontend → Backend (proxy) | http://localhost:5173/api/...        |
| Backend direto             | http://localhost:8000                |
| Swagger / OpenAPI docs     | http://localhost:8000/docs           |
| Redoc                      | http://localhost:8000/redoc          |
| Health backend             | http://localhost:8000/health         |
| Health codex-bridge        | http://localhost:47831/v1/health     |

Fluxo mínimo via API ([endpoints.md](BackEnd/endpoints.md) tem o detalhe):

```bash
# 1. cadastrar usuario
curl -X POST http://localhost:8000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Eu","email":"eu@example.com","password":"SuperSegura123"}'

# 2. enviar mensagem
TOKEN=...   # use o access_token da resposta acima
curl -X POST http://localhost:8000/chat/message \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"message":"Oi, voce esta funcionando?","file_ids":[]}'
```

---

## 7. Modos de execução

### Desenvolvimento (default)

`docker-compose.override.yml` é aplicado automaticamente:
- backend roda com `--reload` e monta `BackEnd/app` no container (alterações no código recarregam o uvicorn);
- log level `DEBUG`.

```bash
docker compose up -d
```

### Produção (sem hot reload)

```bash
docker compose -f docker-compose.yml up -d --build
```

---

## 8. Comandos úteis

| Ação                                         | Comando                                                              |
|----------------------------------------------|----------------------------------------------------------------------|
| Subir tudo (rebuild se mudou)                | `docker compose up -d --build`                                       |
| Parar mantendo dados                         | `docker compose down`                                                |
| Parar apagando volumes (zera DB e uploads!)  | `docker compose down -v`                                             |
| Logs de um serviço                           | `docker compose logs -f backend`                                     |
| Shell no backend                             | `docker compose exec backend bash`                                   |
| psql no banco                                | `docker compose exec db psql -U postgres -d study_book`              |
| Recriar só o backend                         | `docker compose up -d --build backend`                               |
| Ver containers e status                      | `docker compose ps`                                                  |
| Aplicar migração manualmente (se necessário) | `docker compose exec -T db psql -U postgres -d study_book < BackEnd/migrations/001_init.sql` |

---

## 9. Resetar tudo

```bash
docker compose down -v
docker compose up -d --build
docker compose exec codex-bridge codex-bridge login   # OAuth de novo
```

`down -v` apaga `db_data`, `uploads_data` e `codex_bridge_data` — você perde usuários, arquivos enviados e a sessão OAuth do bridge.

---

## 10. Troubleshooting

| Sintoma                                                                       | Provável causa / solução |
|-------------------------------------------------------------------------------|--------------------------|
| `up` falha com `defina JWT_SECRET no .env` ou `defina OPENAI_API_KEY no .env` | `.env` ausente ou variável vazia. Veja a seção 3. |
| Backend retorna 502 ao chamar `/chat/message`                                 | codex-bridge não autenticado. Rode `docker compose exec codex-bridge codex-bridge login`. |
| Upload retorna 415                                                            | Extensão fora de `ALLOWED_FILE_EXTENSIONS` (default: pdf,txt,docx,md). |
| Upload retorna 413                                                            | Arquivo maior que `MAX_UPLOAD_SIZE_MB` (default 20). Ajuste no `.env`. |
| `relation "users" does not exist`                                             | Migração não rodou (volume já existia). Rode o SQL manualmente (seção 8) ou `down -v` e suba de novo. |
| Frontend mostra erro de rede                                                  | Verifique `VITE_API_URL` (default `/api` usa o nginx interno). Rebuild com `docker compose up -d --build frontend`. |
| Porta 5432 já em uso                                                          | Mude `POSTGRES_PORT` no `.env` (ex.: 55432).                                                |
| Mudei `OPENAI_EMBEDDING_DIM`                                                  | Ajuste `vector(N)` em `BackEnd/migrations/001_init.sql` para a nova dim e rode `down -v` + `up -d --build`. |
| Pre-existente: container `study_book_db` não fica healthy                     | Verifique logs (`docker compose logs db`). Pode ser disco cheio ou conflito com outro Postgres rodando local. |

---

## 11. Próximos passos

- [`BackEnd/endpoints.md`](BackEnd/endpoints.md) — referência completa das rotas
- [`BackEnd/README.md`](BackEnd/README.md) — detalhes do backend (estrutura, RAG, segurança)
- [`codex-bridge/README.md`](codex-bridge/README.md) — broker e CLI do codex-bridge
