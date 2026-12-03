import { InboundMessage } from '../store/types';

interface WebhookPayload {
  entry?: {
    changes?: {
      value?: {
        contacts?: { wa_id: string; profile?: { name?: string } }[];
        messages?: { id: string; from: string; type: string; text?: { body: string } }[];
      };
    }[];
  }[];
}

// o mesmo payload pode trazer várias mensagens, e também avisos de status sem mensagem nenhuma
export function parseInbound(payload: WebhookPayload): InboundMessage[] {
  const inbound: InboundMessage[] = [];

  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      if (!value?.messages) continue;

      const names = new Map(
        (value.contacts ?? []).map((c) => [c.wa_id, c.profile?.name ?? null]),
      );
      for (const message of value.messages) {
        if (message.type !== 'text' || !message.text) continue;
        inbound.push({
          waId: message.from,
          name: names.get(message.from) ?? null,
          body: message.text.body,
          waMessageId: message.id,
        });
      }
    }
  }
  return inbound;
}
