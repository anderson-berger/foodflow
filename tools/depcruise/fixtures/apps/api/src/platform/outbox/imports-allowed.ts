import { getDb } from '../db/kysely.js';
import { bindTenant } from './tenant-tx.js';
export const x = [getDb, bindTenant];
