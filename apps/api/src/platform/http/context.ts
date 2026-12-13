import type { Account, Role } from '@foodflow/contracts';
import type { Clock } from '../clock.js';
import type { AppConfig, AppName } from '../config.js';
import type { ImageStorage } from '../images/image-storage.js';
import type { Logger } from '../log.js';
import type { WorkerTrigger } from '../outbox/trigger.js';

/** Montado pelo middleware session. */
export interface SessionContext {
  id: string;
  account: Account;
  app: AppName;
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
    /** O fetch dos provedores de CEP e mapa; os testes passam um falso. */
    fetch: typeof fetch;
    requestId: string;
    logger: Logger;
    session: SessionContext;
    auth: AuthContext;
    /** Montado pelo middleware platformContext, só sob /platform/*. */
    operator: { accountId: string };
  };
}
