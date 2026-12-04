// Handler HTTP do Lambda.
import { S3Client } from '@aws-sdk/client-s3';
import { handle } from 'hono/aws-lambda';
import { createApp } from './app.js';
import { systemClock } from './platform/clock.js';
import { loadConfig } from './platform/config.js';
import { initDb } from './platform/db/kysely.js';
import { S3ImageStorage } from './platform/images/s3-storage.js';
import { LambdaWorkerTrigger } from './platform/outbox/trigger.js';

const config = loadConfig();
// Sem o nome da função, nenhum evento seria disparado: melhor falhar na partida.
if (config.workerFunctionName === undefined) {
  throw new Error('Configuração inválida. WORKER_FUNCTION_NAME: obrigatório no Lambda da API');
}
if (config.imageBucket === undefined) {
  throw new Error('Configuração inválida. IMAGE_BUCKET: obrigatório no Lambda da API');
}
initDb(config.db);
const workerTrigger = new LambdaWorkerTrigger(config.workerFunctionName);

const s3 = new S3Client({});
const imageStorage = new S3ImageStorage({
  bucket: config.imageBucket,
  client: s3,
  presignClient: s3,
});

export const handler = handle(
  createApp({ clock: systemClock, imageStorage, workerTrigger, config }),
);
