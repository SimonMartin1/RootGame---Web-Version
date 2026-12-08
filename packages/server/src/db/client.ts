import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.js';

export type ServerDatabase = ReturnType<typeof drizzle<typeof schema>>;

export function createDbPool(databaseUrl: string): { pool: pg.Pool; db: ServerDatabase } {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  const db = drizzle(pool, { schema });
  return { pool, db };
}
