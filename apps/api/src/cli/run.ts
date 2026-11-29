// Ciclo comum dos comandos: monta o banco, executa, fecha e define o código de saída.
import { fileURLToPath } from 'node:url';
import { closeDb, initDb } from '../platform/db/kysely.js';
import { loadCliEnv, type CliEnv } from './env.js';

/** Executa `command` só quando o arquivo é o ponto de entrada (os testes apenas o importam). */
export async function runIfMain(
  moduleUrl: string,
  command: (env: CliEnv) => Promise<void>,
): Promise<void> {
  if (process.argv[1] !== fileURLToPath(moduleUrl)) return;
  try {
    const env = loadCliEnv();
    initDb(env.db);
    await command(env);
  } catch (err) {
    process.stderr.write(`Erro: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}
