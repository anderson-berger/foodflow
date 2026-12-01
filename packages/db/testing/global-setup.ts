// globalSetup do Vitest, para os projetos que usam banco (db e api): recria o foodflow_test.
import pg from 'pg';
import { databaseUrls, recreateDatabase } from './databases.js';

// Os dois projetos apontam para este arquivo: o banco é preparado uma vez por execução.
const PREPARED = Symbol.for('foodflow.testDatabasePrepared');
const shared = globalThis as { [PREPARED]?: Promise<void> };

/**
 * A trava fica presa até a execução terminar: uma segunda execução ao mesmo tempo espera,
 * em vez de apagar o banco que a primeira está usando.
 */
async function lockTestDatabase(adminUrl: string): Promise<pg.Client> {
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  const lock = `select pg_try_advisory_lock(hashtext('foodflow_test')) as locked`;
  const { rows } = await client.query<{ locked: boolean }>(lock);
  if (!rows[0]?.locked) {
    process.stdout.write('Outra execução dos testes está usando o banco. Esperando...\n');
    await client.query(`select pg_advisory_lock(hashtext('foodflow_test'))`);
  }
  return client;
}

export default async function setup(): Promise<(() => Promise<void>) | undefined> {
  if (shared[PREPARED]) {
    await shared[PREPARED];
    return undefined;
  }

  let lock: pg.Client | undefined;
  shared[PREPARED] = (async () => {
    lock = await lockTestDatabase(databaseUrls('foodflow_test').admin);
    await recreateDatabase('foodflow_test');
  })();
  await shared[PREPARED];

  // Fechar a conexão solta a trava.
  return async () => {
    await lock?.end();
    delete shared[PREPARED];
  };
}
