import { serve } from '@hono/node-server';
import { createNodeWebSocket } from '@hono/node-ws';
import { loadServerConfig } from './config.js';
import { createDbPool } from './db/client.js';
import { ensureDatabaseSchema } from './db/migrate.js';
import { PostgresGamePersistence } from './repositories/persistence.js';
import { RoomManager } from './rooms/roomManager.js';
import { createServerApp, registerWebSocketRoutes } from './app.js';

export * from './db/schema.js';
export * from './auth/tokens.js';
export * from './repositories/persistence.js';
export * from './rooms/roomManager.js';
export * from './app.js';

async function main(): Promise<void> {
  const cfg = loadServerConfig();
  const { pool, db } = createDbPool(cfg.databaseUrl);

  if (cfg.autoMigrate) {
    await ensureDatabaseSchema(pool);
    console.log('[server] Database schema verified');
  }

  const persistence = new PostgresGamePersistence(db);
  const roomManager = new RoomManager(persistence, cfg.authSecret);

  const app = createServerApp({
    persistence,
    roomManager,
    authSecret: cfg.authSecret,
  });

  const { upgradeWebSocket, injectWebSocket } = createNodeWebSocket({ app });
  registerWebSocketRoutes(app, roomManager, upgradeWebSocket);

  const server = serve({
    fetch: app.fetch,
    port: cfg.port,
    hostname: '0.0.0.0',
  });

  injectWebSocket(server);
  console.log(`[server] Listening on http://0.0.0.0:${cfg.port}`);

  const shutdown = async () => {
    roomManager.dispose();
    server.close();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

const isEntrypoint =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.replace(/\\/g, '/').endsWith('/packages/server/src/index.ts');

if (isEntrypoint) {
  void main();
}
