import { randomUUID } from 'node:crypto';

export interface WhatsAppClient {
  // devolve o id que a Meta atribui à mensagem
  sendText(to: string, body: string): Promise<string>;
}

const GRAPH_URL = 'https://graph.facebook.com/v21.0';

export class CloudApiClient implements WhatsAppClient {
  constructor(
    private token: string,
    private phoneNumberId: string,
  ) {}

  async sendText(to: string, body: string) {
    const response = await fetch(`${GRAPH_URL}/${this.phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: { body },
      }),
    });

    const data = (await response.json()) as {
      messages?: { id: string }[];
      error?: { message: string };
    };
    if (!response.ok || !data.messages?.length) {
      throw new Error(data.error?.message ?? `erro ${response.status} na Cloud API`);
    }
    return data.messages[0].id;
  }
}

// usado no desenvolvimento e nos testes, quando não há credenciais da Meta
export class MockClient implements WhatsAppClient {
  async sendText() {
    return `mock.${randomUUID()}`;
  }
}
