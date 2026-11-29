// Mesmo pool de produção (max: 1): uma consulta aninhada vira erro de timeout no CI (spec 000, 6.1).
import { afterAll } from 'vitest';
import { closeDb, initDb } from '../src/platform/db/kysely.js';
import { testConfig } from './http.js';

initDb(testConfig().db);

afterAll(async () => {
  await closeDb();
});
