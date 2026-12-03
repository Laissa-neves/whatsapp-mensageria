import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { MemoryStore } from '../src/store/memory';
import { sign } from '../src/whatsapp/signature';

const APP_SECRET = 'segredo-de-teste';

function payload(id = 'wamid.1', text = 'Oi, quero saber da minha fatura') {
  return {
    entry: [
      {
        changes: [
          {
            value: {
              contacts: [{ wa_id: '5511999990000', profile: { name: 'Marina' } }],
              messages: [{ id, from: '5511999990000', type: 'text', text: { body: text } }],
            },
          },
        ],
      },
    ],
  };
}

function setup(appSecret = APP_SECRET) {
  const store = new MemoryStore();
  const received: string[] = [];
  const app = createApp({
    store,
    verifyToken: 'token',
    appSecret,
    onInbound: (message) => received.push(message.body),
  });
  return { app, store, received };
}

function signed(body: object) {
  const raw = JSON.stringify(body);
  return { raw, signature: sign(Buffer.from(raw), APP_SECRET) };
}

describe('webhook', () => {
  it('responde o challenge quando o token confere', async () => {
    const { app } = setup();
    const response = await request(app)
      .get('/webhook')
      .query({ 'hub.mode': 'subscribe', 'hub.verify_token': 'token', 'hub.challenge': '1234' });
    expect(response.status).toBe(200);
    expect(response.text).toBe('1234');
  });

  it('recusa a verificação com token errado', async () => {
    const { app } = setup();
    const response = await request(app)
      .get('/webhook')
      .query({ 'hub.mode': 'subscribe', 'hub.verify_token': 'outro', 'hub.challenge': '1234' });
    expect(response.status).toBe(403);
  });

  it('salva a mensagem recebida e avisa quem está ouvindo', async () => {
    const { app, store, received } = setup();
    const { raw, signature } = signed(payload());

    const response = await request(app)
      .post('/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', signature)
      .send(raw);

    expect(response.status).toBe(200);
    expect(received).toEqual(['Oi, quero saber da minha fatura']);
    const conversations = await store.listConversations();
    expect(conversations).toHaveLength(1);
    expect(conversations[0].name).toBe('Marina');
  });

  it('recusa payload com assinatura inválida', async () => {
    const { app, store } = setup();
    const response = await request(app)
      .post('/webhook')
      .set('X-Hub-Signature-256', 'sha256=invalida')
      .send(payload());

    expect(response.status).toBe(401);
    expect(await store.listConversations()).toHaveLength(0);
  });

  it('ignora a reentrega da mesma mensagem', async () => {
    const { app, store, received } = setup();
    const { raw, signature } = signed(payload('wamid.repetida'));

    for (let i = 0; i < 2; i++) {
      await request(app)
        .post('/webhook')
        .set('Content-Type', 'application/json')
        .set('X-Hub-Signature-256', signature)
        .send(raw);
    }

    expect(received).toHaveLength(1);
    expect(await store.listMessages('5511999990000')).toHaveLength(1);
  });

  it('aceita aviso de status sem mensagem', async () => {
    const { app, received } = setup('');
    const response = await request(app)
      .post('/webhook')
      .send({ entry: [{ changes: [{ value: { statuses: [{ id: 'wamid.1', status: 'read' }] } }] }] });

    expect(response.status).toBe(200);
    expect(received).toHaveLength(0);
  });
});
