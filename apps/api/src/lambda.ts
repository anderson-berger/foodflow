// Handler HTTP do Lambda.
import { handle } from 'hono/aws-lambda';
import { createApp } from './app.js';
import { systemClock } from './platform/clock.js';
import { loadConfig } from './platform/config.js';
import { initDb } from './platform/db/kysely.js';
import { LambdaWorkerTrigger } from './platform/outbox/trigger.js';

const config = loadConfig();
// Sem o nome da função, nenhum evento seria disparado: melhor falhar na partida.
if (config.workerFunctionName === undefined) {
  throw new Error('Configuração inválida. WORKER_FUNCTION_NAME: obrigatório no Lambda da API');
}
initDb(config.db);
const workerTrigger = new LambdaWorkerTrigger(config.workerFunctionName);

export const handler = handle(createApp({ clock: systemClock, workerTrigger, config }));
