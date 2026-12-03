export type Direction = 'in' | 'out';
export type MessageStatus = 'queued' | 'sent' | 'failed' | 'received';

export interface Message {
  id: string;
  waId: string;
  direction: Direction;
  body: string;
  status: MessageStatus;
  campaignId: string | null;
  waMessageId: string | null;
  error: string | null;
  createdAt: Date;
  sentAt: Date | null;
}

export interface Campaign {
  id: string;
  name: string;
  body: string;
  createdAt: Date;
}

export interface CampaignSummary extends Campaign {
  total: number;
  queued: number;
  sent: number;
  failed: number;
}

export interface Conversation {
  waId: string;
  name: string | null;
  lastMessage: string;
  lastAt: Date;
}

export interface InboundMessage {
  waId: string;
  name: string | null;
  body: string;
  waMessageId: string;
}

export interface Store {
  createCampaign(name: string, body: string, recipients: string[]): Promise<CampaignSummary>;
  getCampaign(id: string): Promise<CampaignSummary | null>;
  enqueueReply(waId: string, body: string): Promise<Message>;
  nextQueued(limit: number): Promise<Message[]>;
  markSent(id: string, waMessageId: string): Promise<Message>;
  markFailed(id: string, error: string): Promise<Message>;
  countSentToday(): Promise<number>;
  // devolve null quando a Meta reentrega uma mensagem que já foi salva
  saveInbound(message: InboundMessage): Promise<Message | null>;
  listConversations(): Promise<Conversation[]>;
  listMessages(waId: string): Promise<Message[]>;
}
