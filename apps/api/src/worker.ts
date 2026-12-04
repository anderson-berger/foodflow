// Handler Lambda do worker: o mesmo para o disparo da API e para o agendamento.
import { systemClock } from './platform/clock.js';
import { loadConfig } from './platform/config.js';
import { initDb } from './platform/db/kysely.js';
import { createLogger } from './platform/log.js';
import { createHandlers } from './platform/outbox/handlers.js';
import { runSweep } from './platform/outbox/sweep.js';

initDb(loadConfig().db);
const logger = createLogger();
const deps = { clock: systemClock, handlers: createHandlers(logger, systemClock), logger };

export const handler = (): Promise<void> => runSweep(deps);
