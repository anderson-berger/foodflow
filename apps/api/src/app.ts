// Ponto único de montagem da aplicação (spec 000, 6.4).
import { Hono } from 'hono';
import type { Clock } from './platform/clock.js';
import type { AppConfig } from './platform/config.js';
import type { AppEnv } from './platform/http/context.js';
import { notFound, onError } from './platform/http/errors.js';
import { originSecret } from './platform/http/middlewares/origin-secret.js';
import { requestId } from './platform/http/middlewares/request-id.js';
import { route } from './platform/http/route.js';
import { createLogger, type Logger } from './platform/log.js';

/** O workerTrigger (6.4) entra na T09, junto com a interface WorkerTrigger. */
export interface AppDeps {
  clock: Clock;
  config: AppConfig;
  /** Só os testes passam um, para capturar o log. */
  logger?: Logger;
}

export function createApp(deps: AppDeps): Hono<AppEnv> {
  const logger = deps.logger ?? createLogger();
  const app = new Hono<AppEnv>().basePath('/api');

  app.use(async (c, next) => {
    c.set('clock', deps.clock);
    c.set('config', deps.config);
    c.set('logger', logger);
    await next();
  });
  // A ordem dos middlewares por prefixo é a da tabela de 7.5.
  app.use(originSecret, requestId);
  app.onError(onError);
  app.notFound(notFound);

  route(app, { method: 'get', path: '/health', public: true }, {}, (c) => c.json({ status: 'ok' }));

  return app;
}
