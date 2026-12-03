import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { createApp } from './app';
import { Dispatcher } from './campaigns/dispatcher';
import { config } from './config';
import { MemoryStore } from './store/memory';
import { PgStore } from './store/pg';
import { CloudApiClient, MockClient } from './whatsapp/client';

const store = config.databaseUrl ? new PgStore(config.databaseUrl) : new MemoryStore();
const client = config.mock
  ? new MockClient()
  : new CloudApiClient(config.token, config.phoneNumberId);

const app = createApp({
  store,
  verifyToken: config.verifyToken,
  appSecret: config.mock ? '' : config.appSecret,
  onInbound: (message) => io.emit('message', message),
});
const httpServer = createServer(app);
const io = new Server(httpServer);

const dispatcher = new Dispatcher(store, client, {
  dailyLimit: config.dailyLimit,
  batchSize: config.batchSize,
  onUpdate: (message) => io.emit('message', message),
});
dispatcher.start(config.dispatchIntervalMs);

httpServer.listen(config.port, () => {
  const mode = config.mock ? 'envios simulados' : 'Cloud API';
  const storage = config.databaseUrl ? 'PostgreSQL' : 'memória';
  console.log(`mensageria na porta ${config.port} (${mode}, ${storage})`);
});
