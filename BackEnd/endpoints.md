# Study Book — Referência de Endpoints

Base URL local: `http://localhost:8000`
Prefixo via nginx do frontend (docker compose): `http://localhost:5173/api`

Todas as rotas, exceto `/auth/register`, `/auth/login` e `/health`, exigem JWT no header:

```
Authorization: Bearer <access_token>
```

Erros são sempre devolvidos como:
```json
{ "detail": "<mensagem>" }
```
Em validação de payload (HTTP 422), `detail` é uma lista de erros do Pydantic.

---

## Sumário

| Grupo          | Método | Rota                          | Auth | Resumo                                |
|----------------|--------|-------------------------------|:----:|---------------------------------------|
| Health         | GET    | `/health`                     |  ❌  | Liveness probe                        |
| Auth           | POST   | `/auth/register`              |  ❌  | Cadastra usuário e devolve JWT        |
| Auth           | POST   | `/auth/login`                 |  ❌  | Autentica e devolve JWT               |
| Auth           | GET    | `/auth/me`                    |  ✅  | Dados do usuário logado               |
| Files          | POST   | `/files/upload`               |  ✅  | Sobe arquivo (multipart)              |
| Files          | GET    | `/files`                      |  ✅  | Lista arquivos do usuário             |
| Files          | DELETE | `/files/{file_id}`            |  ✅  | Remove arquivo + chunks               |
| Conversations  | POST   | `/conversations`              |  ✅  | Cria conversa vazia                   |
| Conversations  | GET    | `/conversations`              |  ✅  | Lista conversas do usuário            |
| Conversations  | GET    | `/conversations/{id}`         |  ✅  | Detalhe + mensagens                   |
| Conversations  | PATCH  | `/conversations/{id}`         |  ✅  | Renomeia / muda estilo                |
| Conversations  | DELETE | `/conversations/{id}`         |  ✅  | Exclui conversa                       |
| Chat           | POST   | `/chat/message`               |  ✅  | Envia mensagem e recebe resposta      |

---

## 0. Health

### `GET /health`
Liveness probe usado pelo Docker.

**Response 200**
```json
{ "status": "ok" }
```

---

## 1. Auth

### `POST /auth/register`

Cadastra um novo usuário e retorna o JWT já pronto para uso.

**Request body** (`application/json`)

| Campo     | Tipo   | Restrições           |
|-----------|--------|----------------------|
| name      | string | 2–120 caracteres     |
| email     | string | formato e-mail       |
| password  | string | 8–128 caracteres     |

```json
{
  "name": "Luigi Neto",
  "email": "luigi@example.com",
  "password": "SuperSegura123"
}
```

**Response 201**
```json
{
  "user": {
    "id": 1,
    "name": "Luigi Neto",
    "email": "luigi@example.com",
    "created_at": "2026-04-27T18:32:01.123Z"
  },
  "token": {
    "access_token": "eyJhbGciOi...",
    "token_type": "bearer",
    "expires_in": 3600
  }
}
```

**Erros**
| Status | Quando |
|--------|--------|
| 409    | E-mail já cadastrado |
| 422    | Validação de campos |

---

### `POST /auth/login`

Autentica com e-mail e senha.

**Request body**
```json
{
  "email": "luigi@example.com",
  "password": "SuperSegura123"
}
```

**Response 200** — mesmo shape do `register`.

**Erros**
| Status | Quando |
|--------|--------|
| 401    | Credenciais inválidas |
| 422    | Validação de campos |

---

### `GET /auth/me`

Retorna o usuário associado ao token.

**Headers**: `Authorization: Bearer <token>`

**Response 200**
```json
{
  "id": 1,
  "name": "Luigi Neto",
  "email": "luigi@example.com",
  "created_at": "2026-04-27T18:32:01.123Z"
}
```

**Erros**
| Status | Quando |
|--------|--------|
| 401    | Token ausente, inválido ou expirado |

---

## 2. Files

Tipos aceitos por padrão: `pdf`, `txt`, `docx`, `md`. Tamanho máximo padrão: 20 MB (configurável via `MAX_UPLOAD_SIZE_MB`).

Após o upload, o backend processa o arquivo de forma síncrona:
`pending → processing → ready` (ou `failed` se a extração falhar).

### `POST /files/upload`

**Headers**
- `Authorization: Bearer <token>`
- `Content-Type: multipart/form-data`

**Form fields**

| Campo | Tipo | Obrigatório | Descrição |
|-------|------|:----------:|-----------|
| file  | binário | sim     | Arquivo a ser enviado |

Exemplo `curl`:
```bash
curl -X POST http://localhost:8000/files/upload \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@./material.pdf"
```

**Response 201**
```json
{
  "id": 12,
  "user_id": 1,
  "original_name": "material.pdf",
  "mime_type": "application/pdf",
  "extension": "pdf",
  "size_bytes": 184231,
  "storage_path": "/app/uploads/1/abcd1234_material.pdf",
  "status": "ready",
  "error_message": null,
  "created_at": "2026-04-27T18:40:11.000Z"
}
```

`status` possíveis: `pending`, `processing`, `ready`, `failed`.
Quando `failed`, `error_message` traz o motivo (ex.: arquivo sem texto extraível).

**Erros**
| Status | Quando |
|--------|--------|
| 400    | Arquivo vazio ou sem nome |
| 401    | Sem auth |
| 413    | Excede `MAX_UPLOAD_SIZE_MB` |
| 415    | Extensão não permitida |

---

### `GET /files`

Lista arquivos do usuário ordenados por upload mais recente.

**Response 200**
```json
[
  {
    "id": 12,
    "user_id": 1,
    "original_name": "material.pdf",
    "mime_type": "application/pdf",
    "extension": "pdf",
    "size_bytes": 184231,
    "storage_path": "/app/uploads/1/abcd1234_material.pdf",
    "status": "ready",
    "error_message": null,
    "created_at": "2026-04-27T18:40:11.000Z"
  }
]
```

---

### `DELETE /files/{file_id}`

Remove o arquivo, seus chunks e o blob do disco. Só remove se pertencer ao usuário autenticado.

**Path params**

| Campo   | Tipo | Descrição          |
|---------|------|--------------------|
| file_id | int  | ID do arquivo      |

**Response 204** — sem corpo.

**Erros**
| Status | Quando |
|--------|--------|
| 401    | Sem auth |
| 404    | Arquivo não existe ou não é do usuário |

---

## 3. Conversations

### `POST /conversations`

Cria uma conversa vazia. Útil quando o frontend quer abrir uma sessão antes de enviar a primeira mensagem. (Conversas também podem ser criadas implicitamente em `POST /chat/message` sem `conversation_id`.)

**Request body**
```json
{
  "title": "Estudo de Algoritmos",
  "response_style": "didatico"
}
```

| Campo          | Tipo   | Obrigatório | Default          | Valores válidos |
|----------------|--------|:-----------:|------------------|-----------------|
| title          | string | não         | `"Nova conversa"`| até 255 chars |
| response_style | string | não         | `"direto"`       | `direto`, `didatico`, `tecnico`, `resumido`, `detalhado`, `casual` |

**Response 201**
```json
{
  "id": 7,
  "user_id": 1,
  "title": "Estudo de Algoritmos",
  "response_style": "didatico",
  "summary": null,
  "created_at": "2026-04-27T18:50:00.000Z",
  "updated_at": "2026-04-27T18:50:00.000Z"
}
```

---

### `GET /conversations`

Lista conversas do usuário, ordenadas por `updated_at` desc.

**Response 200** — array do mesmo shape de `ConversationResponse` acima.

---

### `GET /conversations/{id}`

Detalhe da conversa **com todas as mensagens**.

**Path params**

| Campo | Tipo | Descrição |
|-------|------|-----------|
| id    | int  | ID da conversa |

**Response 200**
```json
{
  "id": 7,
  "user_id": 1,
  "title": "Estudo de Algoritmos",
  "response_style": "didatico",
  "summary": "Usuario focou em ordenação e complexidade...",
  "created_at": "2026-04-27T18:50:00.000Z",
  "updated_at": "2026-04-27T19:11:00.000Z",
  "messages": [
    {
      "id": 21,
      "conversation_id": 7,
      "role": "user",
      "content": "Explique merge sort",
      "created_at": "2026-04-27T18:51:00.000Z"
    },
    {
      "id": 22,
      "conversation_id": 7,
      "role": "assistant",
      "content": "## Merge Sort\n\nDivide e conquista...",
      "created_at": "2026-04-27T18:51:04.000Z"
    }
  ]
}
```

`role`: `user`, `assistant` ou `system`.

**Erros**
| Status | Quando |
|--------|--------|
| 401    | Sem auth |
| 404    | Conversa não existe ou não é do usuário |

---

### `PATCH /conversations/{id}`

Renomeia e/ou troca o estilo de resposta. Campos omitidos não são alterados.

**Request body** (todos opcionais)
```json
{
  "title": "Algoritmos — Sessão 2",
  "response_style": "tecnico"
}
```

**Response 200** — `ConversationResponse` atualizado.

**Erros**
| Status | Quando |
|--------|--------|
| 401    | Sem auth |
| 404    | Conversa não encontrada |
| 422    | `response_style` inválido |

---

### `DELETE /conversations/{id}`

Remove conversa, todas as mensagens e o resumo (cascade).

**Response 204** — sem corpo.

**Erros**
| Status | Quando |
|--------|--------|
| 401    | Sem auth |
| 404    | Conversa não encontrada |

---

## 4. Chat

### `POST /chat/message`

Endpoint principal: envia uma mensagem do usuário, executa o pipeline RAG e retorna a resposta da IA em **Markdown**. Cria a conversa automaticamente se `conversation_id` não for informado.

**Request body**

| Campo            | Tipo            | Obrigatório | Descrição |
|------------------|-----------------|:-----------:|-----------|
| conversation_id  | int \| null     | não         | ID da conversa existente. Se `null`, uma nova conversa é criada usando os primeiros 60 caracteres da mensagem como título. |
| message          | string          | sim         | 1–8000 caracteres |
| file_ids         | int[]           | não         | IDs de arquivos do usuário a usar como contexto. Default `[]`. |
| response_style   | string \| null  | não         | Sobrescreve o estilo da conversa apenas para esta resposta e fica salvo na conversa. Mesmos valores de `/conversations`. |

```json
{
  "conversation_id": 7,
  "message": "Resuma o capítulo 3 do material",
  "file_ids": [12, 14],
  "response_style": "resumido"
}
```

**Response 200**
```json
{
  "conversation_id": 7,
  "user_message": {
    "id": 41,
    "conversation_id": 7,
    "role": "user",
    "content": "Resuma o capítulo 3 do material",
    "created_at": "2026-04-27T19:30:00.000Z"
  },
  "assistant_message": {
    "id": 42,
    "conversation_id": 7,
    "role": "assistant",
    "content": "## Resumo do Capítulo 3\n\n- Ponto 1...\n- Ponto 2...",
    "created_at": "2026-04-27T19:30:03.000Z"
  },
  "used_chunk_ids": [301, 305, 308, 309, 312],
  "summary_updated": false
}
```

| Campo             | Significado |
|-------------------|-------------|
| conversation_id   | ID da conversa (criado se não havia). |
| user_message      | Mensagem do usuário persistida. |
| assistant_message | Resposta da IA em Markdown. |
| used_chunk_ids    | Trechos dos arquivos efetivamente recuperados pelo RAG (top-K). Vazio se nenhum `file_id` foi enviado. |
| summary_updated   | `true` se o serviço de compactação resumiu mensagens antigas após esta resposta. |

**Erros**
| Status | Quando |
|--------|--------|
| 401    | Sem auth |
| 403    | Algum `file_id` não pertence ao usuário |
| 404    | `conversation_id` informado não existe ou não é do usuário |
| 422    | Validação (mensagem vazia, estilo inválido, etc.) |
| 502    | Falha ao consultar o codex-bridge   |

---

## 5. Estilos de resposta

Mapeados em [app/services/chat_service.py](./app/services/chat_service.py) na constante `STYLE_INSTRUCTIONS`:

| Valor       | Comportamento aplicado ao system prompt |
|-------------|-----------------------------------------|
| `direto`    | Objetivo, no máximo um parágrafo por ideia. |
| `didatico`  | Passo a passo, com exemplos quando úteis. |
| `tecnico`   | Terminologia precisa, referencia conceitos. |
| `resumido`  | Bem curto, bullets quando possível. |
| `detalhado` | Cobre nuances, exemplos e exceções. |
| `casual`    | Tom conversacional, amigável, sem perder precisão. |

---

## 6. Compactação automática de contexto

Acontece dentro do `POST /chat/message`, depois de salvar a resposta. Não é um endpoint exposto.

- Disparada quando a conversa passa de `COMPACT_AFTER_MESSAGES` (default 20).
- As últimas `COMPACT_KEEP_RECENT` mensagens (default 8) são preservadas integralmente.
- As mensagens antigas que ainda não foram resumidas são integradas ao `conversations.summary` por uma chamada ao modelo.
- `summary_until_message_id` é o cursor: garante que cada mensagem antiga é resumida no máximo uma vez.
- Em chamadas futuras, o prompt enviado à IA é: **system base + estilo + summary + top-K chunks dos arquivos + mensagens recentes**.
- O response do `/chat/message` informa via `summary_updated` quando a compactação acabou de rodar.

---

## 7. Códigos HTTP comuns

| Código | Significado padrão neste backend |
|--------|----------------------------------|
| 200    | OK |
| 201    | Recurso criado |
| 204    | Sucesso sem corpo (delete) |
| 400    | Payload mal-formado (ex.: arquivo vazio) |
| 401    | Token ausente, inválido ou expirado |
| 403    | Acesso negado (ex.: file_id de outro usuário) |
| 404    | Recurso não existe ou não pertence ao usuário |
| 409    | Conflito (e-mail já cadastrado) |
| 413    | Arquivo maior que o limite |
| 415    | Extensão de arquivo não permitida |
| 422    | Validação Pydantic |
| 500    | Erro inesperado (logado server-side) |
| 502    | Falha ao chamar o codex-bridge |

---

## 8. Cabeçalhos importantes

| Cabeçalho           | Quando enviar                              |
|---------------------|---------------------------------------------|
| `Authorization`     | Em toda rota privada: `Bearer <jwt>` |
| `Content-Type`      | `application/json` (default) ou `multipart/form-data` em `/files/upload` |
| `Accept`            | Opcional, default `application/json` |

---

## 9. Exemplo de fluxo completo (curl)

```bash
# 1. Cadastro
TOKEN=$(curl -s -X POST http://localhost:8000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Luigi","email":"luigi@example.com","password":"SuperSegura123"}' \
  | jq -r '.token.access_token')

# 2. Upload de arquivo
FILE_ID=$(curl -s -X POST http://localhost:8000/files/upload \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@./material.pdf" | jq '.id')

# 3. Pergunta com contexto
curl -s -X POST http://localhost:8000/chat/message \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"message\": \"Resuma o capítulo 3\",
    \"file_ids\": [$FILE_ID],
    \"response_style\": \"didatico\"
  }" | jq
```
