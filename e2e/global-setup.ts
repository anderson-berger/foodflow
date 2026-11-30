// Banco limpo para o E2E: bootstrap, migrations e dev:seed (spec 000, seção 14).
// O Playwright sobe os servidores antes deste arquivo; a API só conecta na primeira consulta.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { E2E_DATABASE, e2eDatabaseUrls } from './env.ts';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

async function withClient<T>(connectionString: string, run: (client: pg.Client) => Promise<T>) {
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
  const sql = readFileSync(new URL('../packages/db/bootstrap.sql', import.meta.url), 'utf8');
  return sql
    .replace(/--.*$/gm, '')
    .split(';')
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '' && !/^create role\b/i.test(statement));
}

const run = (command: string, args: string[], env: Record<string, string> = {}) =>
  execFileSync(command, args, {
    cwd: repoRoot,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, ...env },
  });

export default async function globalSetup() {
  const urls = e2eDatabaseUrls();

  await withClient(urls.admin, async (client) => {
    await client.query(`drop database if exists ${E2E_DATABASE} with (force)`);
    await client.query(`create database ${E2E_DATABASE}`);
  });
  await withClient(urls.adminOnE2e, async (client) => {
    for (const statement of databaseGrants()) await client.query(statement);
  });

  run('npx', [
    'dbmate',
    '--url',
    urls.owner,
    '--migrations-dir',
    'packages/db/migrations',
    // O schema.sql do repositório não é tocado.
    '--no-dump-schema',
    'up',
  ]);

  run('npm', ['run', 'dev:seed'], {
    APP_ENV: 'test',
    STORE_BASE_DOMAIN: 'loja.localhost',
    DATABASE_URL: urls.app,
  });
}
