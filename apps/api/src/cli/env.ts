// Ambiente dos comandos de linha: só o que eles usam, sem as variáveis da API.
import { z } from 'zod';
import type { DbConfig } from '../platform/db/kysely.js';

const LOCAL_DB_HOSTS = ['localhost', '127.0.0.1', 'postgres'];

const schema = z.object({
  APP_ENV: z.enum(['local', 'test', 'stage', 'prod']),
  STORE_BASE_DOMAIN: z.string().min(1),
  DATABASE_URL: z.string().min(1),
});

export interface CliEnv {
  appEnv: z.infer<typeof schema>['APP_ENV'];
  storeBaseDomain: string;
  db: DbConfig;
}

const isLocalDatabase = (url: string | undefined) =>
  url !== undefined && URL.canParse(url) && LOCAL_DB_HOSTS.includes(new URL(url).hostname);

/**
 * Os valores locais só valem com o banco local: um DATABASE_URL remoto sem APP_ENV
 * não pode passar por ambiente de desenvolvimento.
 */
export function loadCliEnv(source: Record<string, string | undefined> = process.env): CliEnv {
  const defaults =
    source.APP_ENV === undefined && isLocalDatabase(source.DATABASE_URL)
      ? { APP_ENV: 'local', STORE_BASE_DOMAIN: 'loja.localhost' }
      : {};
  const parsed = schema.safeParse({ ...defaults, ...source });
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => i.path.join('.'));
    throw new Error(`Configuração inválida. Defina: ${names.join(', ')}`);
  }
  return {
    appEnv: parsed.data.APP_ENV,
    storeBaseDomain: parsed.data.STORE_BASE_DOMAIN,
    db: { connectionString: parsed.data.DATABASE_URL, max: 1, connectionTimeoutMillis: 5000 },
  };
}
