export interface ServerConfig {
  port: number;
  databaseUrl: string;
  authSecret: string;
  autoMigrate: boolean;
}

export function loadServerConfig(): ServerConfig {
  const port = Number(process.env.PORT ?? 3001);
  const databaseUrl =
    process.env.DATABASE_URL ?? 'postgres://root:root@localhost:5432/rootgame';
  const authSecret = process.env.AUTH_SECRET ?? 'dev-only-root-secret-change-in-prod';
  if (!process.env.AUTH_SECRET) {
    console.warn('[server] AUTH_SECRET is not set; using insecure development default');
  }
  const autoMigrate = process.env.AUTO_MIGRATE !== 'false';
  return { port, databaseUrl, authSecret, autoMigrate };
}
