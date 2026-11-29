// Concorrência de Unidades: pool maior para as transações disputarem a mesma linha (spec 000, 6.4).
import { beforeAll, describe, expect, it } from 'vitest';
import { testConfig } from '../../../../test/http.js';
import { closeDb, initDb } from '../../../platform/db/kysely.js';
import { createUnit, openUnit, updateUnit } from '../units.service.js';
import { eventsOf, ownerContext, unitRow } from './fixtures.js';

const PARALLEL = 5;
// Uma rodada só pode passar por sorte sem a trava; várias, não.
const ROUNDS = 10;

beforeAll(async () => {
  await closeDb();
  initDb({ ...testConfig().db, max: 10 });
});

async function newUnit() {
  const ctx = await ownerContext();
  const { id } = await createUnit(ctx, { name: 'Matriz', phone: null, addressLine: null });
  return { ctx, unitId: id };
}

const inParallel = <T>(run: () => Promise<T>) => Array.from({ length: PARALLEL }, run);

describe('abrir ao mesmo tempo', () => {
  it('gera um único evento (trava de linha no setOpen)', async () => {
    for (let round = 0; round < ROUNDS; round++) {
      const { ctx, unitId } = await newUnit();

      const results = await Promise.all(inParallel(() => openUnit(ctx, unitId)));

      expect(results.map((unit) => unit.isOpen)).toEqual(Array(PARALLEL).fill(true));
      await expect(eventsOf(unitId)).resolves.toHaveLength(1);
    }
  });
});

describe('alterar com a mesma version ao mesmo tempo', () => {
  it('uma grava; as outras recebem version_conflict', async () => {
    const { ctx, unitId } = await newUnit();

    const results = await Promise.allSettled(
      inParallel(() => updateUnit(ctx, unitId, { version: 1, name: 'Nova' })),
    );

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const result of results.filter((r) => r.status === 'rejected')) {
      expect(result.reason).toMatchObject({ code: 'version_conflict' });
    }
    await expect(unitRow(ctx.tenantId, unitId)).resolves.toMatchObject({ version: 2 });
  });
});
