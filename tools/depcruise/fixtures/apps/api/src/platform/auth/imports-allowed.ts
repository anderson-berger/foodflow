import { getDb } from '../db/kysely.js';
import { withAccount } from '../db/with-account.js';
export const x = [getDb, withAccount];
