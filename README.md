# WhatsApp Mensageria

Serviço de mensageria sobre a [WhatsApp Cloud API](https://developers.facebook.com/docs/whatsapp/cloud-api) da Meta: disparo de campanhas em lote com limite diário, recebimento de mensagens por webhook e uma inbox em tempo real para responder os contatos.

É uma versão de estudo, com dados fictícios, de um tipo de serviço que já construí em produção para cobrança e atendimento por WhatsApp.

## O que faz

- **Campanhas em lote**: recebe uma lista de números, coloca as mensagens em fila e envia aos poucos.
- **Limite diário**: o disparo para quando o número atinge o limite de envios do dia e retoma no dia seguinte.
- **Webhook**: responde a verificação da Meta, valida a assinatura `X-Hub-Signature-256` e ignora mensagens reentregues.
- **Inbox em tempo real**: as mensagens recebidas e o status dos envios chegam na tela por Socket.io.
- **Modo simulado**: roda sem credenciais da Meta, para desenvolver e testar.

## Stack

Node.js, TypeScript, Express, Socket.io, PostgreSQL, Docker Compose, Vitest e GitHub Actions.

## Como rodar

Sem banco e sem credenciais (tudo em memória, envios simulados):

```bash
cp .env.example .env
npm install
npm run dev
```

Com PostgreSQL, pelo Docker Compose:

```bash
cp .env.example .env
docker compose up --build
```

A inbox abre em `http://localhost:3000`.

### Testando sem a Meta

Crie uma campanha:

```bash
curl -X POST http://localhost:3000/campaigns \
  -H 'Content-Type: application/json' \
  -d '{"name":"Lembrete","body":"Sua fatura vence amanhã","recipients":["(11) 99999-0001"]}'
```

Simule a resposta de um contato, no formato que a Meta envia:

```bash
curl -X POST http://localhost:3000/webhook \
  -H 'Content-Type: application/json' \
  -d '{"entry":[{"changes":[{"value":{"contacts":[{"wa_id":"5511999990001","profile":{"name":"Marina"}}],"messages":[{"id":"wamid.1","from":"5511999990001","type":"text","text":{"body":"Oi, pode me mandar o boleto?"}}]}}]}]}'
```

### Postman

A coleção em `postman/whatsapp-mensageria.postman_collection.json` tem as mesmas requisições, já na ordem de uso. Importe no Postman e rode com o serviço ligado. O id da campanha criada é guardado e usado na consulta seguinte.

### Usando a Cloud API de verdade

No `.env`, defina `WHATSAPP_MOCK=false` e preencha `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET` e `WHATSAPP_VERIFY_TOKEN`. No painel da Meta, cadastre a URL pública do serviço terminada em `/webhook` e assine o campo `messages`.

## API

| Método | Rota | O que faz |
|---|---|---|
| `POST` | `/campaigns` | Cria a campanha e enfileira as mensagens |
| `GET` | `/campaigns/:id` | Mostra o andamento: na fila, enviadas e com falha |
| `GET` | `/conversations` | Lista as conversas, da mais recente para a mais antiga |
| `GET` | `/conversations/:waId/messages` | Mensagens de um contato |
| `POST` | `/conversations/:waId/messages` | Enfileira uma resposta |
| `GET` `POST` | `/webhook` | Verificação e eventos da Meta |

## Como está organizado

```
src/
  app.ts                  rotas HTTP
  server.ts               sobe HTTP, Socket.io e o disparo
  campaigns/dispatcher.ts fila de envio e limite diário
  whatsapp/               cliente da Cloud API, assinatura e leitura do webhook
  store/                  persistência em memória e em PostgreSQL
db/init.sql               tabelas
tests/                    testes das rotas, do webhook e do disparo
```

O acesso a dados fica atrás da interface `Store`, com uma implementação em memória e outra em PostgreSQL. Isso deixa os testes rápidos e sem banco. O cliente do WhatsApp segue a mesma ideia, com uma versão simulada.

## Decisões e limites

- A fila fica na própria tabela de mensagens. Para um único processo de disparo isso basta; com mais de um, seria preciso travar as linhas (`FOR UPDATE SKIP LOCKED`) ou usar uma fila externa.
- Só mensagens de texto. Templates, mídia e os status de entrega e leitura ficaram de fora.
- A inbox não tem login. Em produção, as rotas precisam de autenticação.

## Testes

```bash
npm test
```
