import { getDb } from '../../../platform/db/kysely.js';
import { withAccount } from '../../../platform/db/with-account.js';
import { bindTenant } from '../../../platform/outbox/tenant-tx.js';
export const x = [getDb, withAccount, bindTenant];
