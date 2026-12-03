import { Pool } from 'pg';
import { CampaignSummary, Conversation, InboundMessage, Message, Store } from './types';

const MESSAGE_COLUMNS = `
  id, wa_id AS "waId", direction, body, status, campaign_id AS "campaignId",
  wa_message_id AS "waMessageId", error, created_at AS "createdAt", sent_at AS "sentAt"`;

export class PgStore implements Store {
  private pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
  }

  async createCampaign(name: string, body: string, recipients: string[]) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        'INSERT INTO campaigns (name, body) VALUES ($1, $2) RETURNING id',
        [name, body],
      );
      const id: string = rows[0].id;
      await client.query(
        `INSERT INTO messages (wa_id, direction, body, status, campaign_id)
         SELECT unnest($1::text[]), 'out', $2, 'queued', $3`,
        [recipients, body, id],
      );
      await client.query('COMMIT');
      return (await this.getCampaign(id)) as CampaignSummary;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async getCampaign(id: string) {
    const { rows } = await this.pool.query<CampaignSummary>(
      `SELECT c.id, c.name, c.body, c.created_at AS "createdAt",
              count(m.id)::int AS total,
              count(m.id) FILTER (WHERE m.status = 'queued')::int AS queued,
              count(m.id) FILTER (WHERE m.status = 'sent')::int AS sent,
              count(m.id) FILTER (WHERE m.status = 'failed')::int AS failed
         FROM campaigns c
         LEFT JOIN messages m ON m.campaign_id = c.id
        WHERE c.id = $1
        GROUP BY c.id`,
      [id],
    );
    return rows[0] ?? null;
  }

  async enqueueReply(waId: string, body: string) {
    const { rows } = await this.pool.query<Message>(
      `INSERT INTO messages (wa_id, direction, body, status)
       VALUES ($1, 'out', $2, 'queued') RETURNING ${MESSAGE_COLUMNS}`,
      [waId, body],
    );
    return rows[0];
  }

  async nextQueued(limit: number) {
    const { rows } = await this.pool.query<Message>(
      `SELECT ${MESSAGE_COLUMNS} FROM messages
        WHERE status = 'queued' ORDER BY created_at LIMIT $1`,
      [limit],
    );
    return rows;
  }

  async markSent(id: string, waMessageId: string) {
    const { rows } = await this.pool.query<Message>(
      `UPDATE messages SET status = 'sent', wa_message_id = $2, sent_at = now()
        WHERE id = $1 RETURNING ${MESSAGE_COLUMNS}`,
      [id, waMessageId],
    );
    return rows[0];
  }

  async markFailed(id: string, error: string) {
    const { rows } = await this.pool.query<Message>(
      `UPDATE messages SET status = 'failed', error = $2
        WHERE id = $1 RETURNING ${MESSAGE_COLUMNS}`,
      [id, error],
    );
    return rows[0];
  }

  async countSentToday() {
    const { rows } = await this.pool.query(
      `SELECT count(*)::int AS total FROM messages
        WHERE direction = 'out' AND sent_at >= date_trunc('day', now())`,
    );
    return rows[0].total as number;
  }

  async saveInbound(inbound: InboundMessage) {
    if (inbound.name) {
      await this.pool.query(
        `INSERT INTO contacts (wa_id, name) VALUES ($1, $2)
         ON CONFLICT (wa_id) DO UPDATE SET name = EXCLUDED.name`,
        [inbound.waId, inbound.name],
      );
    }
    const { rows } = await this.pool.query<Message>(
      `INSERT INTO messages (wa_id, direction, body, status, wa_message_id)
       VALUES ($1, 'in', $2, 'received', $3)
       ON CONFLICT (wa_message_id) DO NOTHING
       RETURNING ${MESSAGE_COLUMNS}`,
      [inbound.waId, inbound.body, inbound.waMessageId],
    );
    return rows[0] ?? null;
  }

  async listConversations() {
    const { rows } = await this.pool.query<Conversation>(
      `SELECT DISTINCT ON (m.wa_id)
              m.wa_id AS "waId", c.name, m.body AS "lastMessage",
              coalesce(m.sent_at, m.created_at) AS "lastAt"
         FROM messages m
         LEFT JOIN contacts c ON c.wa_id = m.wa_id
        WHERE m.status IN ('sent', 'received')
        ORDER BY m.wa_id, coalesce(m.sent_at, m.created_at) DESC`,
    );
    return rows.sort((a, b) => b.lastAt.getTime() - a.lastAt.getTime());
  }

  async listMessages(waId: string) {
    const { rows } = await this.pool.query<Message>(
      `SELECT ${MESSAGE_COLUMNS} FROM messages WHERE wa_id = $1 ORDER BY created_at`,
      [waId],
    );
    return rows;
  }
}
