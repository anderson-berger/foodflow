import type { Clock } from '../clock.js';
import type { AppConfig } from '../config.js';
import type { Logger } from '../log.js';

/** Variables do contexto do Hono. O AuthContext entra na T06. */
export interface AppEnv {
  Variables: {
    clock: Clock;
    config: AppConfig;
    requestId: string;
    logger: Logger;
  };
}
