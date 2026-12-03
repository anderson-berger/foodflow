// Seed do funcionamento (spec 005, 12; tarefa 005/T04). O caso do devSeed com o forno-alto
// existente está em cli/__tests__/dev-seed.test.ts: os slugs são fixos, e dois arquivos de
// teste chamando o devSeed ao mesmo tempo disputam a criação.
import { describe, expect, it, vi } from 'vitest';
import { createTenant, createUnitRaw } from '../../../../test/factories.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { DEMO_OPERATION, seedUnitOperation } from '../index.js';

vi.setConfig({ testTimeout: 30_000 });

const counts = (tenantId: string) =>
  withTenant({ tenantId, accountId: null }, async (tx) => ({
    settings: (await tx.selectFrom('unitSettings').select('unitId').execute()).length,
    shifts: (await tx.selectFrom('unitShifts').select('id').execute()).length,
    neighborhoods: (await tx.selectFrom('unitNeighborhoods').select('id').execute()).length,
  }));

describe('seedUnitOperation', () => {
  it('grava uma vez; a segunda chamada não grava', async () => {
    const { id: tenantId } = await createTenant();
    const unitId = await createUnitRaw(tenantId);
    const run = () =>
      withTenant({ tenantId, accountId: null }, (tx) =>
        seedUnitOperation(tx, unitId, DEMO_OPERATION['forno-alto']),
      );

    await expect(run()).resolves.toBe(true);
    await expect(counts(tenantId)).resolves.toEqual({ settings: 1, shifts: 7, neighborhoods: 3 });
    await expect(run()).resolves.toBe(false);
    await expect(counts(tenantId)).resolves.toEqual({ settings: 1, shifts: 7, neighborhoods: 3 });
  });

  it('o nonna-verde: terça a domingo, 18:00–23:30, taxa fixa, sem bairros', async () => {
    const { id: tenantId } = await createTenant();
    const unitId = await createUnitRaw(tenantId);
    await withTenant({ tenantId, accountId: null }, (tx) =>
      seedUnitOperation(tx, unitId, DEMO_OPERATION['nonna-verde']),
    );
    const shifts = await withTenant({ tenantId, accountId: null }, (tx) =>
      tx.selectFrom('unitShifts').select(['weekday', 'opensAt', 'closesAt']).execute(),
    );
    expect(shifts.map((s) => s.weekday).sort()).toEqual([0, 2, 3, 4, 5, 6]);
    expect(shifts.every((s) => s.opensAt === 1080 && s.closesAt === 1410)).toBe(true);
    await expect(counts(tenantId)).resolves.toEqual({ settings: 1, shifts: 6, neighborhoods: 0 });
  });
});
