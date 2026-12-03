import { Message, Store } from '../store/types';
import { WhatsAppClient } from '../whatsapp/client';

interface DispatcherOptions {
  dailyLimit: number;
  batchSize: number;
  onUpdate?: (message: Message) => void;
}

export class Dispatcher {
  private running = false;

  constructor(
    private store: Store,
    private client: WhatsAppClient,
    private options: DispatcherOptions,
  ) {}

  // envia o próximo lote da fila sem passar do limite diário do número
  async tick(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      const sentToday = await this.store.countSentToday();
      const remaining = this.options.dailyLimit - sentToday;
      if (remaining <= 0) return 0;

      const batch = await this.store.nextQueued(Math.min(this.options.batchSize, remaining));
      for (const message of batch) {
        let updated: Message;
        try {
          const waMessageId = await this.client.sendText(message.waId, message.body);
          updated = await this.store.markSent(message.id, waMessageId);
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          updated = await this.store.markFailed(message.id, reason);
        }
        this.options.onUpdate?.(updated);
      }
      return batch.length;
    } finally {
      this.running = false;
    }
  }

  start(intervalMs: number) {
    const timer = setInterval(() => {
      this.tick().catch((error) => console.error('falha no disparo:', error));
    }, intervalMs);
    return () => clearInterval(timer);
  }
}
