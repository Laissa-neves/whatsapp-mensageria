import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { MemoryStore } from '../src/store/memory';

function setup() {
  const store = new MemoryStore();
  const app = createApp({ store, verifyToken: 'token', appSecret: '' });
  return { app, store };
}

describe('campanhas', () => {
  it('cria a campanha e coloca as mensagens na fila', async () => {
    const { app } = setup();
    const response = await request(app)
      .post('/campaigns')
      .send({
        name: 'Lembrete de vencimento',
        body: 'Sua fatura vence amanhã',
        recipients: ['(11) 99999-0001', '11 99999-0002'],
      });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ total: 2, queued: 2, sent: 0 });

    const found = await request(app).get(`/campaigns/${response.body.id}`);
    expect(found.body.name).toBe('Lembrete de vencimento');
  });

  it('não repete o mesmo número na campanha', async () => {
    const { app } = setup();
    const response = await request(app)
      .post('/campaigns')
      .send({ name: 'Aviso', body: 'Olá', recipients: ['11999990001', '(11) 99999-0001'] });

    expect(response.body.total).toBe(1);
  });

  it('recusa campanha sem destinatário ou com número inválido', async () => {
    const { app } = setup();
    const empty = await request(app)
      .post('/campaigns')
      .send({ name: 'Aviso', body: 'Olá', recipients: [] });
    const invalid = await request(app)
      .post('/campaigns')
      .send({ name: 'Aviso', body: 'Olá', recipients: ['123'] });

    expect(empty.status).toBe(400);
    expect(invalid.status).toBe(400);
  });

  it('devolve 404 para campanha inexistente', async () => {
    const { app } = setup();
    expect((await request(app).get('/campaigns/nao-existe')).status).toBe(404);
  });

  it('coloca a resposta da operadora na fila da conversa', async () => {
    const { app, store } = setup();
    const response = await request(app)
      .post('/conversations/5511999990001/messages')
      .send({ body: 'Bom dia, já verifico para você' });

    expect(response.status).toBe(201);
    expect(response.body.status).toBe('queued');
    expect(await store.nextQueued(10)).toHaveLength(1);
  });
});
