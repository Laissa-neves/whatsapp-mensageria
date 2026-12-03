import { describe, expect, it } from 'vitest';
import { Dispatcher } from '../src/campaigns/dispatcher';
import { MemoryStore } from '../src/store/memory';
import { MockClient, WhatsAppClient } from '../src/whatsapp/client';

const numbers = (total: number) =>
  Array.from({ length: total }, (_, i) => `55119999900${String(i).padStart(2, '0')}`);

describe('dispatcher', () => {
  it('envia a fila em lotes', async () => {
    const store = new MemoryStore();
    const campaign = await store.createCampaign('Aviso', 'Sua fatura vence amanhã', numbers(5));
    const dispatcher = new Dispatcher(store, new MockClient(), { dailyLimit: 100, batchSize: 2 });

    expect(await dispatcher.tick()).toBe(2);
    expect(await dispatcher.tick()).toBe(2);
    expect(await dispatcher.tick()).toBe(1);
    expect(await dispatcher.tick()).toBe(0);

    const summary = await store.getCampaign(campaign.id);
    expect(summary).toMatchObject({ total: 5, sent: 5, queued: 0, failed: 0 });
  });

  it('para quando o limite diário é atingido', async () => {
    const store = new MemoryStore();
    const campaign = await store.createCampaign('Aviso', 'Olá', numbers(10));
    const dispatcher = new Dispatcher(store, new MockClient(), { dailyLimit: 3, batchSize: 5 });

    expect(await dispatcher.tick()).toBe(3);
    expect(await dispatcher.tick()).toBe(0);

    const summary = await store.getCampaign(campaign.id);
    expect(summary).toMatchObject({ sent: 3, queued: 7 });
  });

  it('marca como falha sem interromper o lote', async () => {
    const store = new MemoryStore();
    const [bad, good] = numbers(2);
    const campaign = await store.createCampaign('Aviso', 'Olá', [bad, good]);

    const client: WhatsAppClient = {
      async sendText(to) {
        if (to === bad) throw new Error('número não está no WhatsApp');
        return 'wamid.ok';
      },
    };
    const updates: string[] = [];
    const dispatcher = new Dispatcher(store, client, {
      dailyLimit: 100,
      batchSize: 10,
      onUpdate: (message) => updates.push(message.status),
    });

    await dispatcher.tick();

    expect(updates).toEqual(['failed', 'sent']);
    expect(await store.getCampaign(campaign.id)).toMatchObject({ sent: 1, failed: 1 });
    const [failed] = await store.listMessages(bad);
    expect(failed.error).toBe('número não está no WhatsApp');
  });
});
