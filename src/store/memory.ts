import { randomUUID } from 'node:crypto';
import {
  Campaign,
  CampaignSummary,
  Conversation,
  InboundMessage,
  Message,
  Store,
} from './types';

export class MemoryStore implements Store {
  private campaigns = new Map<string, Campaign>();
  private messages: Message[] = [];
  private names = new Map<string, string>();

  async createCampaign(name: string, body: string, recipients: string[]) {
    const campaign: Campaign = { id: randomUUID(), name, body, createdAt: new Date() };
    this.campaigns.set(campaign.id, campaign);
    for (const waId of recipients) {
      this.messages.push(this.newOutbound(waId, body, campaign.id));
    }
    return this.summary(campaign);
  }

  async getCampaign(id: string) {
    const campaign = this.campaigns.get(id);
    return campaign ? this.summary(campaign) : null;
  }

  async enqueueReply(waId: string, body: string) {
    const message = this.newOutbound(waId, body, null);
    this.messages.push(message);
    return message;
  }

  async nextQueued(limit: number) {
    return this.messages.filter((m) => m.status === 'queued').slice(0, limit);
  }

  async markSent(id: string, waMessageId: string) {
    const message = this.find(id);
    message.status = 'sent';
    message.waMessageId = waMessageId;
    message.sentAt = new Date();
    return message;
  }

  async markFailed(id: string, error: string) {
    const message = this.find(id);
    message.status = 'failed';
    message.error = error;
    return message;
  }

  async countSentToday() {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    return this.messages.filter(
      (m) => m.direction === 'out' && m.sentAt !== null && m.sentAt >= startOfDay,
    ).length;
  }

  async saveInbound(inbound: InboundMessage) {
    if (this.messages.some((m) => m.waMessageId === inbound.waMessageId)) return null;
    if (inbound.name) this.names.set(inbound.waId, inbound.name);
    const message: Message = {
      id: randomUUID(),
      waId: inbound.waId,
      direction: 'in',
      body: inbound.body,
      status: 'received',
      campaignId: null,
      waMessageId: inbound.waMessageId,
      error: null,
      createdAt: new Date(),
      sentAt: null,
    };
    this.messages.push(message);
    return message;
  }

  async listConversations() {
    const byContact = new Map<string, Conversation>();
    for (const m of this.messages) {
      if (m.status === 'queued' || m.status === 'failed') continue;
      const at = m.sentAt ?? m.createdAt;
      const current = byContact.get(m.waId);
      if (!current || at >= current.lastAt) {
        byContact.set(m.waId, {
          waId: m.waId,
          name: this.names.get(m.waId) ?? null,
          lastMessage: m.body,
          lastAt: at,
        });
      }
    }
    return [...byContact.values()].sort((a, b) => b.lastAt.getTime() - a.lastAt.getTime());
  }

  async listMessages(waId: string) {
    return this.messages.filter((m) => m.waId === waId);
  }

  private newOutbound(waId: string, body: string, campaignId: string | null): Message {
    return {
      id: randomUUID(),
      waId,
      direction: 'out',
      body,
      status: 'queued',
      campaignId,
      waMessageId: null,
      error: null,
      createdAt: new Date(),
      sentAt: null,
    };
  }

  private find(id: string) {
    const message = this.messages.find((m) => m.id === id);
    if (!message) throw new Error(`mensagem ${id} não encontrada`);
    return message;
  }

  private summary(campaign: Campaign): CampaignSummary {
    const own = this.messages.filter((m) => m.campaignId === campaign.id);
    const count = (status: string) => own.filter((m) => m.status === status).length;
    return {
      ...campaign,
      total: own.length,
      queued: count('queued'),
      sent: count('sent'),
      failed: count('failed'),
    };
  }
}
