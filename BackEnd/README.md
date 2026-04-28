# Study Book — Backend

Backend de uma aplicação SaaS de chat com arquivos como contexto (RAG), em Python.

## Stack

- **FastAPI** — framework web async
- **SQLAlchemy 2.0** + **PostgreSQL** + **pgvector** — ORM e banco vetorial
- **codex-bridge** — chat das conversas e compactação de histórico (sem custo direto OpenAI)
- **OpenAI API** — usado **apenas para embeddings** (RAG/pgvector)
- **JWT** (python-jose) + **bcrypt** (passlib) — autenticação
- **pypdf** + **python-docx** — extração de texto
- **tiktoken** — chunking por tokens
- **Pydantic v2** — validação

## Estrutura

```
BackEnd/
├── app/
│   ├── main.py                 # bootstrap FastAPI
│   ├── config.py               # settings via .env
│   ├── database.py             # engine + Session + Base
│   ├── controllers/            # routers (auth, files, conversations, chat)
│   ├── services/               # regra de negócio
│   ├── repositories/           # acesso a dados
│   ├── middlewares/            # auth (JWT)
│   ├── models/                 # SQLAlchemy models
│   ├── schemas/                # Pydantic
│   ├── lib/                    # jwt, hashing, ai_client
│   └── utils/                  # logger, text helpers
├── migrations/001_init.sql     # schema inicial
├── uploads/                    # arquivos persistidos por usuário
├── requirements.txt
└── .env.example
```

## Setup

### 1. PostgreSQL com pgvector

```bash
# via docker
docker run -d --name study-book-pg \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=study_book \
  -p 5432:5432 \
  pgvector/pgvector:pg16
```

### 2. Variáveis de ambiente

```bash
cp .env.example .env
# edite .env e preencha OPENAI_API_KEY, JWT_SECRET, DATABASE_URL
```

### 3. Dependências

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 4. Migração

```bash
psql "$DATABASE_URL" -f migrations/001_init.sql
```

> Se mudar `OPENAI_EMBEDDING_DIM`, ajuste `vector(1536)` no SQL para a nova dimensão.

### 5. Executar

```bash
uvicorn app.main:app --reload
# docs em http://localhost:8000/docs
```

## Endpoints

### Auth
| Método | Rota              | Descrição                        |
|--------|-------------------|----------------------------------|
| POST   | `/auth/register`  | Cadastro (`name`, `email`, `password`) |
| POST   | `/auth/login`     | Login → JWT                      |
| GET    | `/auth/me`        | Usuário logado (Bearer token)    |

### Files
| Método | Rota                | Descrição                         |
|--------|---------------------|-----------------------------------|
| POST   | `/files/upload`     | Upload (`multipart/form-data`)    |
| GET    | `/files`            | Lista arquivos do usuário         |
| DELETE | `/files/{id}`       | Remove arquivo + chunks           |

Tipos aceitos: `pdf`, `txt`, `docx`, `md`. Limite padrão: 20 MB.

Após upload, o arquivo é processado **sincronamente**: extração de texto → chunking por tokens → embeddings → persistência em `pgvector`. O status reflete o pipeline (`pending → processing → ready | failed`).

### Conversations
| Método | Rota                          | Descrição                |
|--------|-------------------------------|--------------------------|
| POST   | `/conversations`              | Criar (estilo opcional)  |
| GET    | `/conversations`              | Lista do usuário         |
| GET    | `/conversations/{id}`         | Detalhe + mensagens      |
| PATCH  | `/conversations/{id}`         | Renomear / mudar estilo  |
| DELETE | `/conversations/{id}`         | Excluir                  |

### Chat
| Método | Rota             | Descrição |
|--------|------------------|-----------|
| POST   | `/chat/message`  | Envia mensagem; cria a conversa se não vier `conversation_id`. |

Body:
```json
{
  "conversation_id": 12,            // opcional
  "message": "Resuma o capítulo 3",
  "file_ids": [1, 5, 7],            // arquivos como contexto
  "response_style": "didatico"      // opcional, sobrescreve o da conversa
}
```

Estilos aceitos: `direto`, `didatico`, `tecnico`, `resumido`, `detalhado`, `casual`.

A resposta é sempre devolvida em **Markdown** dentro de `assistant_message.content`.

## Pipeline RAG (resumido)

1. Validação de propriedade dos `file_ids`.
2. Mensagem do usuário é persistida.
3. Embedding da pergunta → busca por similaridade (cosine) limitada aos arquivos selecionados.
4. Prompt montado com:
   - system base + estilo solicitado;
   - resumo compactado da conversa (se houver);
   - top-K trechos dos arquivos;
   - mensagens recentes não compactadas.
5. Chamada ao **codex-bridge** (`POST /v1/chat`); resposta salva em Markdown.
6. **Compactação automática:** após N mensagens, mensagens antigas são resumidas em `conversations.summary` (com `summary_until_message_id` marcando o ponto), e somente as recentes são reenviadas em chamadas futuras.

Parâmetros relevantes do `.env`:

| Variável                  | Default | O que controla |
|---------------------------|---------|----------------|
| `CHUNK_SIZE_TOKENS`       | 500     | Tamanho do chunk |
| `CHUNK_OVERLAP_TOKENS`    | 50      | Sobreposição |
| `TOP_K_CHUNKS`            | 5       | Trechos recuperados por mensagem |
| `COMPACT_AFTER_MESSAGES`  | 20      | Gatilho de compactação |
| `COMPACT_KEEP_RECENT`     | 8       | Mensagens recentes preservadas |

## Codex Bridge — primeiro login (OAuth PKCE)

O codex-bridge precisa autenticar uma vez via OAuth antes de servir respostas. A sessão fica em volume Docker (`codex_bridge_data`), então só é necessário uma vez.

```bash
# 1. suba os serviços
docker compose up -d --build

# 2. dispare o login dentro do container
docker compose exec codex-bridge codex-bridge login

# siga a URL impressa no terminal e faça login no navegador.
# o callback automatico volta para o broker e a sessao é persistida.

# 3. verifique
docker compose exec codex-bridge codex-bridge whoami
```

Para deslogar: `docker compose exec codex-bridge codex-bridge --json status` / `codex-bridge logout` ou apague o volume `codex_bridge_data`.

## Segurança

- Senhas via bcrypt (passlib).
- JWT com expiração configurável; rotas protegidas via `HTTPBearer` + `get_current_user`.
- Todas as queries por arquivos / conversas / chunks filtram por `user_id`, prevenindo acesso cruzado.
- Validação de extensão e tamanho de upload.
- Variáveis sensíveis em `.env` (nunca expostas ao frontend).
- Validação de entrada via Pydantic (incluindo `EmailStr`).
