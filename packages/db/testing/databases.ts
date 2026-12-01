// Os bancos descartáveis dos testes e do E2E. Cada um é recriado do zero: o de
// desenvolvimento não é tocado, e uma API local ligada nele não interfere em nada.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

/** Só estes nomes podem ser apagados. */
export type DisposableDatabase = 'foodflow_test' | 'foodflow_e2e';

const LOCAL_DB_HOSTS = ['localhost', '127.0.0.1', 'postgres'];
const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));

function required(name: string): URL {
  const value = process.env[name];
  if (!value) throw new Error(`Defina ${name} (o devcontainer e o CI já definem)`);
  return new URL(value);
}

/** A mesma conexão, apontando para outro banco. */
function onDatabase(url: URL, database: string): string {
  const copy = new URL(url);
  copy.pathname = `/${database}`;
  return copy.toString();
}

/** As conexões de um banco descartável, a partir das variáveis do banco de desenvolvimento. */
export function databaseUrls(database: DisposableDatabase) {
  const app = required('DATABASE_URL');
  const owner = required('DATABASE_URL_DIRECT');

  // Administrador do banco local e do CI (a senha "postgres" só existe neles).
  const admin = new URL(
    process.env.TEST_ADMIN_DATABASE_URL ?? `postgres://postgres:postgres@${app.host}/postgres`,
  );
  if (!admin.searchParams.has('sslmode')) admin.searchParams.set('sslmode', 'disable');

  // Um banco vai ser apagado: nunca fora de um Postgres local.
  for (const url of [app, owner, admin]) {
    if (!LOCAL_DB_HOSTS.includes(url.hostname)) {
      throw new Error(`Os testes só rodam com Postgres local (host recebido: ${url.hostname})`);
    }
  }

  return {
    app: onDatabase(app, database),
    owner: onDatabase(owner, database),
    admin: admin.toString(),
    adminOnDatabase: onDatabase(admin, database),
  };
}

export async function withClient<T>(
  connectionString: string,
  run: (client: pg.Client) => Promise<T>,
): Promise<T> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

/**
 * O bootstrap.sql cria os papéis, que valem para o servidor inteiro e já existem, e dá as
 * permissões, que são de cada banco. Aqui vai só a segunda parte, lida do mesmo arquivo.
 */
function databaseGrants(): string[] {
  const sql = readFileSync(new URL('../bootstrap.sql', import.meta.url), 'utf8');
  return sql
    .replace(/--.*$/gm, '')
    .split(';')
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '' && !/^create role\b/i.test(statement));
}

/** Apaga e cria o banco, com as permissões e todas as migrations. */
export async function recreateDatabase(database: DisposableDatabase): Promise<void> {
  const urls = databaseUrls(database);

  await withClient(urls.admin, async (client) => {
    await client.query(`drop database if exists ${database} with (force)`);
    await client.query(`create database ${database}`);
  });
  await withClient(urls.adminOnDatabase, async (client) => {
    for (const statement of databaseGrants()) await client.query(statement);
  });

  execFileSync(
    'npx',
    [
      'dbmate',
      '--url',
      urls.owner,
      '--migrations-dir',
      'packages/db/migrations',
      // O schema.sql do repositório não é tocado.
      '--no-dump-schema',
      'up',
    ],
    { cwd: repoRoot, stdio: ['ignore', 'ignore', 'inherit'] },
  );
}
