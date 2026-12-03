// O que o checkout confere da unidade (pedidos/base-do-checkout: B9–B14).
import { sql } from 'kysely';
import { describe, expect, it, vi } from 'vitest';
import { createTenant, createUnitRaw } from '../../../../test/factories.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { DEMO_OPERATION, orderingConditions, seedUnitOperation } from '../index.js';
import { openAllWeek, tenantWithUnit } from './fixtures.js';

vi.setConfig({ testTimeout: 30_000 });

const ZONE = 'America/Sao_Paulo';

/** Unidade aberta 24 h, com a operação do forno-alto do seed. */
async function seededUnit() {
  const { tenantId, unitId } = await tenantWithUnit();
  await withTenant({ tenantId, accountId: null }, (tx) =>
    seedUnitOperation(tx, unitId, DEMO_OPERATION['forno-alto']),
  );
  return { tenantId, unitId };
}

const conditions = (tenantId: string, unitId: string) =>
  withTenant({ tenantId, accountId: null }, (tx) => orderingConditions(tx, unitId, ZONE));

describe('B9. unidade aberta 24 h, do seed', () => {
  it('traz tudo o que o checkout confere', async () => {
    const { tenantId, unitId } = await seededUnit();

    const found = (await conditions(tenantId, unitId))!;

    expect(found.open).toBe(true);
    expect(found.unit).toEqual({ id: unitId, name: 'Matriz', phone: null });
    expect(found.now).toBeInstanceOf(Date);
    expect(found.delivery).toEqual({
      mode: 'neighborhoods',
      feeCents: null,
      minutes: { min: 45, max: 70 },
    });
    expect(found.neighborhoods.map((n) => [n.name, n.feeCents])).toEqual([
      ['Centro', 300],
      ['Jardim', 600],
      ['Vila Nova', 900],
    ]);
    expect(found.pickup).toEqual({ enabled: true, minutes: { min: 20, max: 30 } });
    expect(found.minOrderCents).toBe(2000);
    expect(found.payments).toEqual({
      cash: true,
      pix: true,
      credit: true,
      debit: true,
      meal_voucher: true,
    });
    expect(found.pix).toEqual({
      key: '123e4567-e12b-12d1-a456-426655440000',
      merchantName: 'Forno Alto',
      merchantCity: 'Sao Paulo',
    });
    expect(found.autoCancelMinutes).toBeNull();
  });
});

describe('B10. fechada', () => {
  it('pausada → open false', async () => {
    const { tenantId, unitId } = await seededUnit();
    await withTenant({ tenantId, accountId: null }, (tx) =>
      tx
        .updateTable('units')
        .set({ pausedUntil: sql<Date>`now() + interval '1 hour'` })
        .where('id', '=', unitId)
        .execute(),
    );

    expect((await conditions(tenantId, unitId))!.open).toBe(false);
  });

  it('sem turno → open false', async () => {
    const { tenantId, unitId } = await tenantWithUnit();
    await withTenant({ tenantId, accountId: null }, (tx) =>
      seedUnitOperation(tx, unitId, { ...DEMO_OPERATION['forno-alto'], shifts: [] }),
    );

    expect((await conditions(tenantId, unitId))!.open).toBe(false);
  });
});

describe('B11. sem unit_settings', () => {
  it('a unidade não vende', async () => {
    const { tenantId, unitId } = await tenantWithUnit();
    await openAllWeek(tenantId, unitId);

    const found = (await conditions(tenantId, unitId))!;

    expect(found.open).toBe(true);
    expect(found.delivery).toEqual({ mode: 'off', feeCents: null, minutes: null });
    expect(found.neighborhoods).toEqual([]);
    expect(found.pickup).toEqual({ enabled: false, minutes: null });
    expect(found.minOrderCents).toBe(0);
    expect(found.payments).toEqual({
      cash: false,
      pix: false,
      credit: false,
      debit: false,
      meal_voucher: false,
    });
    expect(found.pix).toBeNull();
    expect(found.autoCancelMinutes).toBeNull();
  });
});

describe('B12. bairro inativo', () => {
  it('fica fora de neighborhoods', async () => {
    const { tenantId, unitId } = await seededUnit();
    await withTenant({ tenantId, accountId: null }, (tx) =>
      tx
        .updateTable('unitNeighborhoods')
        .set({ active: false })
        .where('unitId', '=', unitId)
        .where('name', '=', 'Jardim')
        .execute(),
    );

    const found = (await conditions(tenantId, unitId))!;

    expect(found.neighborhoods.map((n) => n.name)).toEqual(['Centro', 'Vila Nova']);
  });
});

describe('B13. unidade que não é do tenant', () => {
  it('de outro tenant → null; inexistente → null', async () => {
    const { tenantId } = await tenantWithUnit();
    const otherTenant = (await createTenant()).id;
    const otherUnit = await createUnitRaw(otherTenant);

    await expect(conditions(tenantId, otherUnit)).resolves.toBeNull();
    await expect(conditions(tenantId, '00000000-0000-4000-8000-000000000000')).resolves.toBeNull();
  });
});

describe('B14. auto_cancel_minutes', () => {
  it('15 gravado direto na linha → autoCancelMinutes 15', async () => {
    const { tenantId, unitId } = await seededUnit();
    await withTenant({ tenantId, accountId: null }, (tx) =>
      tx
        .updateTable('unitSettings')
        .set({ autoCancelMinutes: 15 })
        .where('unitId', '=', unitId)
        .execute(),
    );

    expect((await conditions(tenantId, unitId))!.autoCancelMinutes).toBe(15);
  });
});
