// Handler Lambda do worker: o mesmo para o disparo da API e para o agendamento.
import { S3Client } from '@aws-sdk/client-s3';
import { systemClock } from './platform/clock.js';
import { loadConfig } from './platform/config.js';
import { initDb } from './platform/db/kysely.js';
import { createLogger } from './platform/log.js';
import { S3ImageStorage } from './platform/images/s3-storage.js';
import { createHandlers } from './platform/outbox/handlers.js';
import { runSweep } from './platform/outbox/sweep.js';

const config = loadConfig();
if (config.imageBucket === undefined) {
  throw new Error('Configuração inválida. IMAGE_BUCKET: obrigatório no Lambda do worker');
}
initDb(config.db);
const logger = createLogger();
const s3 = new S3Client({});
const imageStorage = new S3ImageStorage({
  bucket: config.imageBucket,
  client: s3,
  presignClient: s3,
});
const deps = {
  clock: systemClock,
  handlers: createHandlers(logger, systemClock, imageStorage),
  logger,
};

export const handler = (): Promise<void> => runSweep(deps);
