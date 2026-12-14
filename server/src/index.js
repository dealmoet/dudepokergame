import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import express from 'express';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import { config as defaultConfig } from './config.js';
import { PlayerStore } from './db/store.js';
import { TableManager } from './engine/TableManager.js';
import { registerSocketHandlers } from './socket/registerHandlers.js';
import { TelegramBotClient } from './bot/telegramBot.js';
import { createAvatarProxyHandler } from './bot/avatarProxy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function createAppServer(overrides = {}) {
  const cfg = { ...defaultConfig, ...overrides };
  const store = new PlayerStore({
    databaseUrl: cfg.databaseUrl,
    filePath: cfg.storeFilePath,
  });
  await store.init();

  const corsOrigins =
    cfg.corsOrigin === '*'
      ? true
      : cfg.corsOrigin
          .split(',')
          .map((o) => o.trim().replace(/\/+$/, ''))
          .filter(Boolean);

  const app = express();
  app.use(cors({ origin: corsOrigins }));
  app.use(express.json());

  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: {
      origin: corsOrigins,
      methods: ['GET', 'POST'],
    },
  });

  const tableManager = new TableManager({ store, io });
  registerSocketHandlers(io, { store, tableManager, config: cfg });

  const botClient = new TelegramBotClient({
    botToken: cfg.botToken,
    webappUrl: cfg.webappUrl,
    botUsername: cfg.botUsername,
    appShortName: cfg.appShortName,
    store,
    config: cfg,
    onBalanceChange: (pid, balance) => tableManager.emitBalance(pid, balance),
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      storage: cfg.databaseUrl ? 'postgres' : cfg.storeFilePath === ':memory:' ? 'memory' : 'json',
      tables: tableManager.tables.size,
      botEnabled: Boolean(cfg.botToken),
    });
  });

  app.get('/api/avatar/:telegramId', createAvatarProxyHandler({ botToken: cfg.botToken }));

  app.post('/api/telegram/webhook', async (req, res) => {
    try {
      await botClient.handleUpdate(req.body);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ ok: false });
    }
  });

  if (cfg.serveStatic) {
    const clientDist = path.resolve(__dirname, '../../client/dist');
    app.use(express.static(clientDist));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  async function shutdown() {
    botClient.stop();
    await tableManager.destroyAll();
    io.close();
    await store.close();
    server.close();
  }

  return { app, server, io, store, tableManager, botClient, shutdown };
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const instance = await createAppServer();
  instance.server.listen(defaultConfig.port, () => {
    console.log(`[PokerBot Server] Listening on http://localhost:${defaultConfig.port}`);
    if (defaultConfig.botToken) {
      instance.botClient.startPolling();
      console.log('[PokerBot Server] Telegram Bot polling started');
    } else {
      console.log('[PokerBot Server] BOT_TOKEN not set — running in local/guest mode');
    }
  });

  const handleSignal = async () => {
    console.log('[PokerBot Server] Shutting down gracefully...');
    await instance.shutdown();
    process.exit(0);
  };
  process.on('SIGINT', handleSignal);
  process.on('SIGTERM', handleSignal);
}
