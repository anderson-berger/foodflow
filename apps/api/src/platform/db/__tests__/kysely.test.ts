import { sql } from 'kysely';
import { describe, expect, it } from 'vitest';
import { testConfig } from '../../../../test/http.js';
import { closeDb, getDb, initDb } from '../kysely.js';

describe('initDb / getDb / closeDb', () => {
  it('getDb() antes de initDb() e initDb() duas vezes lançam; depois de closeDb() volta a funcionar', async () => {
    await closeDb(); // o setup global já tinha iniciado o banco
    expect(() => getDb()).toThrow('initDb não foi chamado');

    initDb(testConfig().db);
    expect(() => initDb(testConfig().db)).toThrow('initDb já foi chamado');

    await closeDb();
    expect(() => getDb()).toThrow('initDb não foi chamado');

    const db = initDb(testConfig().db);
    expect(getDb()).toBe(db);
  });

  it('conecta como foodflow_app e converte os nomes para camelCase', async () => {
    const result = await sql<{ dbRole: string }>`select current_user as db_role`.execute(getDb());
    expect(result.rows).toEqual([{ dbRole: 'foodflow_app' }]);
  });
});
