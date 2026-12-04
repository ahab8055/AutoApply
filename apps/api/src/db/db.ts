import { resolve } from 'node:path';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import * as schema from './schema';

export type Db = NodePgDatabase<typeof schema>;
export const DB = Symbol('DB');

export function createDb(databaseUrl: string) {
  const pool = new Pool({ connectionString: databaseUrl });
  return { pool, db: drizzle(pool, { schema }) };
}

export function runMigrations(db: Db) {
  return migrate(db, { migrationsFolder: resolve(__dirname, '../../drizzle') });
}
