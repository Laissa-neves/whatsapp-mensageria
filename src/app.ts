import express, { Request, Response } from 'express';
import path from 'node:path';
import { Message, Store } from './store/types';
import { isValidSignature } from './whatsapp/signature';
import { parseInbound } from './whatsapp/webhook';

interface AppOptions {
  store: Store;
  verifyToken: string;
  appSecret: string;
  onInbound?: (message: Message) => void;
}

type RawRequest = Request & { rawBody?: Buffer };

// a Cloud API espera o número com o código do país; sem ele, assume Brasil
function normalizePhone(value: unknown): string {
  const digits = String(value).replace(/\D/g, '');
  return digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
}

export function createApp({ store, verifyToken, appSecret, onInbound }: AppOptions) {
  const app = express();

  // a assinatura do webhook é calculada sobre o corpo cru, então ele é guardado antes do parse
  app.use(
    express.json({
      verify: (req, _res, buffer) => {
        (req as RawRequest).rawBody = buffer;
      },
    }),
  );
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.get('/health', (_req, res) => res.json({ status: 'ok' }));

  // verificação que a Meta faz ao cadastrar a URL do webhook
  app.get('/webhook', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    if (mode === 'subscribe' && token === verifyToken) {
      return res.status(200).send(String(req.query['hub.challenge'] ?? ''));
    }
    res.sendStatus(403);
  });

  app.post('/webhook', async (req: RawRequest, res: Response) => {
    if (appSecret) {
      const signature = req.header('x-hub-signature-256');
      if (!req.rawBody || !isValidSignature(req.rawBody, signature, appSecret)) {
        return res.sendStatus(401);
      }
    }

    for (const inbound of parseInbound(req.body)) {
      const saved = await store.saveInbound(inbound);
      if (saved) onInbound?.(saved);
    }
    res.sendStatus(200);
  });

  app.post('/campaigns', async (req, res) => {
    const { name, body, recipients } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim() || typeof body !== 'string' || !body.trim()) {
      return res.status(400).json({ error: 'name e body são obrigatórios' });
    }
    if (!Array.isArray(recipients) || recipients.length === 0) {
      return res.status(400).json({ error: 'informe ao menos um destinatário' });
    }

    const numbers = [...new Set(recipients.map(normalizePhone))];
    if (numbers.some((n) => n.length < 12 || n.length > 15)) {
      return res.status(400).json({ error: 'há números de telefone inválidos' });
    }

    res.status(201).json(await store.createCampaign(name.trim(), body.trim(), numbers));
  });

  app.get('/campaigns/:id', async (req, res) => {
    const campaign = await store.getCampaign(req.params.id);
    if (!campaign) return res.sendStatus(404);
    res.json(campaign);
  });

  app.get('/conversations', async (_req, res) => {
    res.json(await store.listConversations());
  });

  app.get('/conversations/:waId/messages', async (req, res) => {
    res.json(await store.listMessages(req.params.waId));
  });

  app.post('/conversations/:waId/messages', async (req, res) => {
    const body = req.body?.body;
    if (typeof body !== 'string' || !body.trim()) {
      return res.status(400).json({ error: 'body é obrigatório' });
    }
    res.status(201).json(await store.enqueueReply(req.params.waId, body.trim()));
  });

  return app;
}
