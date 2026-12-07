// Ponto único de montagem do banco (spec 000, 6.4).
import type { DB } from '@foodflow/db';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import { createLogger } from '../log.js';

export interface DbConfig {
  connectionString: string;
  max: number;
  connectionTimeoutMillis: number;
}

let instance: Kysely<DB> | undefined;

// A coluna date volta como 'YYYY-MM-DD', sem passar por Date (decisão 143).
pg.types.setTypeParser(pg.types.builtins.DATE, (value: string) => value);

export function initDb(config: DbConfig): Kysely<DB> {
  if (instance) throw new Error('initDb já foi chamado');
  const pool = new pg.Pool(config);
  // Sem este ouvinte, a queda de uma conexão ociosa derruba o processo.
  pool.on('error', (err) => createLogger().error({ err }, 'erro em conexão ociosa do banco'));
  instance = new Kysely<DB>({
    dialect: new PostgresDialect({ pool }),
    // Só nomes de coluna são convertidos: sem a opção, as chaves de dentro de um jsonb
    // (ex.: o payload do outbox) voltariam diferentes do que foi gravado.
    plugins: [new CamelCasePlugin({ maintainNestedObjectKeys: true })],
  });
  return instance;
}

export function getDb(): Kysely<DB> {
  if (!instance) throw new Error('initDb não foi chamado');
  return instance;
}

export async function closeDb(): Promise<void> {
  const current = instance;
  instance = undefined;
  await current?.destroy();
}
