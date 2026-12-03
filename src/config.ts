import 'dotenv/config';

function int(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export const config = {
  port: int('PORT', 3000),
  mock: process.env.WHATSAPP_MOCK !== 'false',
  token: process.env.WHATSAPP_TOKEN ?? '',
  phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? '',
  appSecret: process.env.WHATSAPP_APP_SECRET ?? '',
  verifyToken: process.env.WHATSAPP_VERIFY_TOKEN ?? '',
  dailyLimit: int('DAILY_LIMIT', 250),
  batchSize: int('BATCH_SIZE', 20),
  dispatchIntervalMs: int('DISPATCH_INTERVAL_MS', 5000),
  databaseUrl: process.env.DATABASE_URL ?? '',
};
