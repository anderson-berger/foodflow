// Servidor de desenvolvimento em Node puro.
import { randomBytes } from 'node:crypto';
import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { systemClock } from './platform/clock.js';
import { loadConfig } from './platform/config.js';
import { closeDb, initDb } from './platform/db/kysely.js';
import { createLogger } from './platform/log.js';
import { DEFAULT_IMAGE_DIR, DiskImageStorage } from './platform/images/disk-storage.js';
import { createHandlers } from './platform/outbox/handlers.js';
import { runSweep } from './platform/outbox/sweep.js';
import { InProcessWorkerTrigger } from './platform/outbox/trigger.js';

// Valores do ambiente local (spec 000, seção 13); o que estiver no ambiente tem prioridade.
// O DATABASE_URL vem do devcontainer.
const config = loadConfig({
  APP_ENV: 'local',
  ALLOWED_ORIGINS: JSON.stringify({
    'http://localhost:9000': 'admin',
    'http://127.0.0.1:9100': 'platform',
  }),
  SESSION_COOKIE_NAME: 'ff_session',
  SESSION_COOKIE_SECURE: 'false',
  STORE_BASE_DOMAIN: 'loja.localhost',
  ADMIN_URL: 'http://localhost:9000',
  ...process.env,
});
initDb(config.db);

const logger = createLogger();
// O segredo muda a cada partida: reiniciar a API invalida os envios pendentes (5 min), o que é aceito em dev.
const imageStorage = new DiskImageStorage({
  dir: config.imageDiskDir ?? DEFAULT_IMAGE_DIR,
  secret: randomBytes(32),
  clock: systemClock,
});
const worker = {
  clock: systemClock,
  handlers: createHandlers(logger, systemClock, imageStorage),
  logger,
};
const workerTrigger = new InProcessWorkerTrigger(worker);
const app = createApp({ clock: systemClock, imageStorage, workerTrigger, config, logger });
// No lugar do agendamento do Lambda.
const sweep = setInterval(() => {
  runSweep(worker).catch((err: unknown) => logger.error({ err }, 'falha na varredura'));
}, 30_000);
const server = serve({ fetch: app.fetch, port: 3000 }, ({ port }) => {
  logger.info(`API em http://localhost:${port}/api`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    clearInterval(sweep);
    server.close();
    void closeDb().finally(() => process.exit(0));
  });
}
