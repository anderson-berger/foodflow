import type { Account, Role } from '@foodflow/contracts';
import type { Clock } from '../clock.js';
import type { AppConfig } from '../config.js';
import type { ImageStorage } from '../images/image-storage.js';
import type { Logger } from '../log.js';
import type { WorkerTrigger } from '../outbox/trigger.js';

/** Montado pelo middleware session. */
export interface SessionContext {
  id: string;
  account: Account;
  activeTenantId: string | null;
}

/** Montado pelo middleware tenantContext (spec 000, 7.5). */
export interface AuthContext {
  accountId: string;
  tenantId: string;
  membershipId: string;
  role: Role;
  /** owner → 'all'; os demais, as unidades de membership_units. */
  unitScope: 'all' | readonly string[];
}

/** Variables do contexto do Hono. `session` e `auth` só existem sob os prefixos de 7.5. */
export interface AppEnv {
  Variables: {
    clock: Clock;
    imageStorage: ImageStorage;
    workerTrigger: WorkerTrigger;
    config: AppConfig;
    requestId: string;
    logger: Logger;
    session: SessionContext;
    auth: AuthContext;
  };
}
