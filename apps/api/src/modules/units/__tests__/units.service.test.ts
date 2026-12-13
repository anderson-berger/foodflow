// Casos de uso (spec 000, seção 15: U1, U3, U4, U7 e a parte de repositório do O1).
import { describe, expect, it } from 'vitest';
import { CreateUnitInput } from '@foodflow/contracts';
import { createUnitRaw } from '../../../../test/factories.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { newId } from '../../../platform/ids.js';
import { outbox } from '../../../platform/outbox/append.js';
import { outboxPending } from '../../../platform/outbox/trigger.js';
import { unitStatusChanged } from '../units.events.js';
import { closeUnit, createUnit, listUnits, openUnit, updateUnit } from '../units.service.js';
import { eventsOf, openAllWeek, ownerContext, unitRow } from './fixtures.js';

const newUnit = (name = 'Matriz') => CreateUnitInput.parse({ name });

describe('U1. criar', () => {
  it('nasce fechada, com version 1 e sem evento', async () => {
    const ctx = await ownerContext();
    const unit = await createUnit(ctx, newUnit());

    expect(unit).toMatchObject({
      name: 'Matriz',
      phone: null,
      addressLine: null,
      isOpen: false,
      status: {
        open: false,
        paused: false,
        closesAt: null,
        opensAt: null,
        timeZone: 'America/Sao_Paulo',
      },
      pausedUntil: null,
      version: 1,
    });
    await expect(unitRow(ctx.tenantId, unit.id)).resolves.toMatchObject({
      tenantId: ctx.tenantId,
    });
    await expect(eventsOf(unit.id)).resolves.toEqual([]);
  });

  it('a lista vem ordenada por nome e respeita o escopo', async () => {
    const ctx = await ownerContext();
    const c = await createUnit(ctx, newUnit('Centro'));
    const a = await createUnit(ctx, newUnit('Aeroporto'));
    await createUnit(ctx, newUnit('Bairro'));
    const names = async (unitScope: 'all' | string[]) =>
      (await listUnits({ ...ctx, unitScope })).map((unit) => unit.name);

    await expect(names('all')).resolves.toEqual(['Aeroporto', 'Bairro', 'Centro']);
    await expect(names([c.id, a.id])).resolves.toEqual(['Aeroporto', 'Centro']);
    await expect(names([])).resolves.toEqual([]);
  });
});

describe('U3. version', () => {
  it('antiga → version_conflict, sem gravar; atual → version + 1', async () => {
    const ctx = await ownerContext();
    const created = await createUnit(
      ctx,
      CreateUnitInput.parse({
        name: 'Matriz',
        phone: '11987654321',
        address: {
          postalCode: '01310100',
          street: 'Rua A',
          number: '1',
          district: 'Centro',
          city: 'São Paulo',
          state: 'SP',
        },
      }),
    );

    const updated = await updateUnit(ctx, created.id, { version: 1, name: 'Nova' });
    expect(updated).toMatchObject({
      name: 'Nova',
      // Campos ausentes na entrada não mudam.
      phone: '11987654321',
      addressLine: 'Rua A, 1 – Centro, São Paulo/SP',
      version: 2,
    });
    expect(Date.parse(updated.updatedAt)).toBeGreaterThan(Date.parse(created.updatedAt));

    await expect(updateUnit(ctx, created.id, { version: 1, name: 'Velha' })).rejects.toMatchObject({
      code: 'version_conflict',
    });
    await expect(unitRow(ctx.tenantId, created.id)).resolves.toMatchObject({
      name: 'Nova',
      version: 2,
    });
  });

  it('null apaga o campo', async () => {
    const ctx = await ownerContext();
    const { id } = await createUnit(
      ctx,
      CreateUnitInput.parse({ name: 'Matriz', phone: '1133334444' }),
    );
    await expect(updateUnit(ctx, id, { version: 1, phone: null })).resolves.toMatchObject({
      phone: null,
    });
  });

  it('unidade que não existe → not_found, e não version_conflict', async () => {
    const ctx = await ownerContext();
    await expect(updateUnit(ctx, newId(), { version: 1, name: 'Xis' })).rejects.toMatchObject({
      code: 'not_found',
    });
  });
});

describe('U4. pausar e retomar', () => {
  it('só gera evento quando o estado muda', async () => {
    const ctx = await ownerContext();
    const unitId = await createUnitRaw(ctx.tenantId);
    await openAllWeek(ctx.tenantId, unitId);
    const now = ctx.clock.now();
    const event = (isOpen: boolean) => ({
      tenantId: ctx.tenantId,
      type: 'unit.status_changed',
      aggregateType: 'unit',
      aggregateId: unitId,
      payload: { unitId, isOpen, changedBy: ctx.accountId },
      status: 'pending',
      attempts: 0,
      occurredAt: now,
      nextAttemptAt: now,
    });

    await expect(closeUnit(ctx, unitId)).resolves.toMatchObject({ isOpen: false });
    await expect(closeUnit(ctx, unitId)).resolves.toMatchObject({ isOpen: false });
    await expect(eventsOf(unitId)).resolves.toMatchObject([event(false)]);

    await expect(openUnit(ctx, unitId)).resolves.toMatchObject({ isOpen: true });
    await expect(openUnit(ctx, unitId)).resolves.toMatchObject({ isOpen: true });
    await expect(eventsOf(unitId)).resolves.toMatchObject([event(false), event(true)]);
  });

  it('marca a requisição só quando gravou evento', async () => {
    const ctx = await ownerContext();
    const unitId = await createUnitRaw(ctx.tenantId);
    await openAllWeek(ctx.tenantId, unitId);
    const pendingAfter = async (run: () => Promise<unknown>) => {
      const store = { pending: false };
      await outboxPending.run(store, run);
      return store.pending;
    };

    await expect(pendingAfter(() => closeUnit(ctx, unitId))).resolves.toBe(true);
    await expect(pendingAfter(() => closeUnit(ctx, unitId))).resolves.toBe(false);
  });
});

describe('U7. pausar e retomar não mudam o version', () => {
  it('um update com a version lida antes do open passa', async () => {
    const ctx = await ownerContext();
    const { id, version } = await createUnit(ctx, newUnit());
    await openAllWeek(ctx.tenantId, id);

    await expect(closeUnit(ctx, id)).resolves.toMatchObject({ version });
    await expect(openUnit(ctx, id)).resolves.toMatchObject({ version });
    await closeUnit(ctx, id);
    await openUnit(ctx, id);

    await expect(updateUnit(ctx, id, { version, name: 'Nova' })).resolves.toMatchObject({
      isOpen: true,
      version: version + 1,
    });
  });
});

describe('O1. transação que falha depois do append', () => {
  it('não deixa evento', async () => {
    const ctx = await ownerContext();
    const unitId = await createUnitRaw(ctx.tenantId);

    await expect(
      withTenant(ctx, async (tx) => {
        await outbox.append(
          tx,
          unitStatusChanged({ id: unitId, isOpen: true }, ctx.accountId),
          ctx.clock,
        );
        throw new Error('falha depois do append');
      }),
    ).rejects.toThrow('falha depois do append');

    await expect(eventsOf(unitId)).resolves.toEqual([]);
  });
});
