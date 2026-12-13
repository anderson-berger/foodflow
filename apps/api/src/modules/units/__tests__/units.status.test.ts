// O estado de "aberta" (spec 005, 13.3; tarefa 005/T05: O7 a O11, O13, O14, S1 e S2).
import { PublicStore, Unit, UnitOperation } from '@foodflow/contracts';
import { sql } from 'kysely';
import { describe, expect, it, vi } from 'vitest';
import { createTenant, createUnitRaw } from '../../../../test/factories.js';
import { createTestApp } from '../../../../test/http.js';
import { devSeed } from '../../../cli/dev-seed.js';
import { authApp, errorCode } from '../../../platform/auth/__tests__/helpers.js';
import { tenantDomainsRepo } from '../../../platform/db/global-repos/tenant-domains.repo.js';
import { getDb } from '../../../platform/db/kysely.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { newId } from '../../../platform/ids.js';
import { eventsOf, openAllWeek, signInMember, tenantWithUnit, unitRow } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const dbNow = async (): Promise<Date> =>
  (await sql<{ now: Date }>`select now() as now`.execute(getDb())).rows[0]!.now;

/** Uma hora local de um instante, como "HH:MM" (24 h). */
const localClock = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(at);

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
/** Minuto da semana (domingo 00:00 = 0) de um instante no fuso. */
function minuteOfWeek(at: Date, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value]),
  );
  return WEEKDAYS[parts.weekday!]! * 1440 + Number(parts.hour) * 60 + Number(parts.minute);
}

/** Um turno de `length` minutos que começa `offset` minutos depois do minuto da semana dado. */
function shiftAround(minuteOfWeekNow: number, offset: number, length: number) {
  const start = (((minuteOfWeekNow + offset) % 10080) + 10080) % 10080;
  return {
    weekday: Math.floor(start / 1440),
    opensAt: start % 1440,
    closesAt: (start + length) % 1440,
  };
}

async function putShifts(
  tenantId: string,
  unitId: string,
  shifts: ReturnType<typeof shiftAround>[],
) {
  await withTenant({ tenantId, accountId: null }, (tx) =>
    tx
      .insertInto('unitShifts')
      .values(shifts.map((shift) => ({ id: newId(), tenantId, unitId, ...shift })))
      .execute(),
  );
}

async function setup(role: 'owner' | 'attendant' = 'owner') {
  const app = authApp();
  const { tenantId, unitId } = await tenantWithUnit();
  const cookie = await signInMember(app, tenantId, role, role === 'owner' ? [] : [unitId]);
  const send = (method: 'GET' | 'POST', path: string, target = unitId) =>
    app.request(`/staff/units/${target}${path}`, { method, cookie });
  const getUnit = async () => Unit.parse(await (await send('GET', '')).json());
  return { app, tenantId, unitId, cookie, send, getUnit };
}

async function publicStore(tenantId: string, slug: string) {
  const host = `${slug}.loja.localhost`;
  await tenantDomainsRepo.insert({ host, tenantId, kind: 'platform' });
  return createTestApp().app.request(`/api/public/stores/by-host/${host}`);
}

describe('O7. pausar', () => {
  it('numa unidade com 24 h: paused_until = meia-noite local do dia seguinte', async () => {
    const { tenantId, unitId, send, getUnit } = await setup();
    await openAllWeek(tenantId, unitId);
    expect((await getUnit()).isOpen).toBe(true);

    const res = await send('POST', '/close');

    expect(res.status).toBe(200);
    const unit = Unit.parse(await res.json());
    expect(unit).toMatchObject({ isOpen: false, status: { open: false, paused: true } });
    const row = await unitRow(tenantId, unitId);
    expect(row.pausedUntil).toEqual(new Date(unit.pausedUntil!));
    expect(localClock(row.pausedUntil!, 'America/Sao_Paulo')).toBe('00:00');
    const now = await dbNow();
    expect(row.pausedUntil!.getTime()).toBeGreaterThan(now.getTime());
    expect(row.pausedUntil!.getTime() - now.getTime()).toBeLessThanOrEqual(24 * 3_600_000);
  });

  it('numa unidade sem turno → 422 unit_not_in_shift, sem gravar nem gerar evento', async () => {
    const { tenantId, unitId, send } = await setup();

    const res = await send('POST', '/close');

    expect(res.status).toBe(422);
    expect(await errorCode(res)).toBe('unit_not_in_shift');
    expect((await unitRow(tenantId, unitId)).pausedUntil).toBeNull();
    await expect(eventsOf(unitId)).resolves.toEqual([]);
  });
});

describe('O8. retomar', () => {
  it('numa unidade pausada: paused_until nulo e aberta', async () => {
    const { tenantId, unitId, send } = await setup();
    await openAllWeek(tenantId, unitId);
    await send('POST', '/close');

    const res = await send('POST', '/open');

    expect(res.status).toBe(200);
    expect(Unit.parse(await res.json())).toMatchObject({
      isOpen: true,
      pausedUntil: null,
      status: { open: true, paused: false },
    });
    expect((await unitRow(tenantId, unitId)).pausedUntil).toBeNull();
    await expect(eventsOf(unitId)).resolves.toMatchObject([
      { payload: { isOpen: false } },
      { payload: { isOpen: true } },
    ]);
  });
});

describe('O9. atendente', () => {
  it('pausa a unidade dele (200) e não a de outra unidade (404)', async () => {
    const app = authApp();
    const { tenantId, unitId } = await tenantWithUnit();
    const other = await createUnitRaw(tenantId, 'Outra');
    await openAllWeek(tenantId, unitId);
    await openAllWeek(tenantId, other);
    const cookie = await signInMember(app, tenantId, 'attendant', [unitId]);
    const close = (id: string) =>
      app.request(`/staff/units/${id}/close`, { method: 'POST', cookie });

    expect((await close(unitId)).status).toBe(200);
    expect((await close(other)).status).toBe(404);
    expect((await unitRow(tenantId, other)).pausedUntil).toBeNull();
  });
});

describe('O10. pausa vencida', () => {
  it('paused_until no passado: aberta no admin e na loja pública', async () => {
    const { tenantId, unitId, getUnit } = await setup();
    await openAllWeek(tenantId, unitId);
    await withTenant({ tenantId, accountId: null }, (tx) =>
      tx
        .updateTable('units')
        .set({ pausedUntil: sql<Date>`now() - interval '1 minute'` })
        .where('id', '=', unitId)
        .execute(),
    );

    expect(await getUnit()).toMatchObject({ isOpen: true, status: { open: true, paused: false } });
    const tenant = await getDb()
      .selectFrom('tenants')
      .select('slug')
      .where('id', '=', tenantId)
      .executeTakeFirstOrThrow();
    const store = PublicStore.parse(await (await publicStore(tenantId, tenant.slug)).json());
    expect(store.units[0]).toMatchObject({ isOpen: true, status: { open: true } });
  });
});

describe('O11. a chave Pix não sai na loja', () => {
  it('o JSON bruto só tem os booleanos de pagamento', async () => {
    const { app, tenantId, unitId, cookie } = await setup();
    const KEY = '123e4567-e12b-12d1-a456-426655440000';
    const put = await app.request(`/staff/units/${unitId}/settings`, {
      method: 'PUT',
      cookie,
      body: {
        version: 0,
        deliveryMode: 'off',
        deliveryFeeCents: null,
        pickupEnabled: true,
        minOrderCents: 0,
        deliveryMinutes: null,
        pickupMinutes: { min: 10, max: 20 },
        payments: { cash: true, pix: true, credit: false, debit: false, mealVoucher: false },
        pix: { keyType: 'random', key: KEY, merchantName: 'Forno Alto', merchantCity: 'Sao Paulo' },
        autoCancelMinutes: null,
      },
    });
    expect(put.status).toBe(200);
    const tenant = await getDb()
      .selectFrom('tenants')
      .select('slug')
      .where('id', '=', tenantId)
      .executeTakeFirstOrThrow();

    const text = await (await publicStore(tenantId, tenant.slug)).text();

    const keys = new Set<string>();
    const walk = (value: unknown): void => {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') {
        for (const [key, inner] of Object.entries(value)) {
          keys.add(key);
          // O único "pix" do JSON é o booleano de payments.
          if (key === 'pix') expect(typeof inner).toBe('boolean');
          walk(inner);
        }
      }
    };
    walk(JSON.parse(text));
    for (const forbidden of ['pixKey', 'key', 'keyType', 'merchantName', 'merchantCity']) {
      expect(keys.has(forbidden)).toBe(false);
    }
    expect(text).not.toContain(KEY);
    expect(text).not.toContain('Forno Alto');
    expect((JSON.parse(text) as PublicStore).units[0]!.payments).toEqual({
      cash: true,
      pix: true,
      credit: false,
      debit: false,
      mealVoucher: false,
    });
  });
});

describe('O13. fuso do restaurante', () => {
  const ZONE = 'America/Manaus';

  it('o status é calculado em Manaus, não em São Paulo', async () => {
    const tenantId = (await createTenant()).id;
    await getDb()
      .updateTable('tenants')
      .set({ timeZone: ZONE })
      .where('id', '=', tenantId)
      .execute();
    const inside = await createUnitRaw(tenantId, 'Dentro');
    const outside = await createUnitRaw(tenantId, 'Fora');
    const now = await dbNow();
    const manaus = minuteOfWeek(now, ZONE);
    // Dentro: 30 min antes até 30 min depois do agora de Manaus (em São Paulo, já seria passado).
    await putShifts(tenantId, inside, [shiftAround(manaus, -30, 60)]);
    // Fora: começa daqui a 45 min de Manaus (contém o agora de São Paulo, não o de Manaus).
    await putShifts(tenantId, outside, [shiftAround(manaus, 45, 30)]);
    const app = authApp();
    const cookie = await signInMember(app, tenantId, 'owner');

    const get = async (unitId: string) =>
      Unit.parse(await (await app.request(`/staff/units/${unitId}`, { cookie })).json());

    expect(await get(inside)).toMatchObject({ isOpen: true, status: { open: true } });
    expect(await get(outside)).toMatchObject({ isOpen: false, status: { open: false } });
  });
});

describe('O14. unidade sem configuração, pública', () => {
  it('entrega off, retirada desligada, mínimo 0, nada ligado, sem turno', async () => {
    const { tenantId } = await tenantWithUnit();
    const tenant = await getDb()
      .selectFrom('tenants')
      .select('slug')
      .where('id', '=', tenantId)
      .executeTakeFirstOrThrow();

    const store = PublicStore.parse(await (await publicStore(tenantId, tenant.slug)).json());

    expect(store.units[0]).toMatchObject({
      isOpen: false,
      status: {
        open: false,
        paused: false,
        closesAt: null,
        opensAt: null,
        timeZone: 'America/Sao_Paulo',
      },
      week: [],
      delivery: { mode: 'off', feeCents: null, neighborhoods: [], minutes: null },
      pickup: { enabled: false, minutes: null },
      minOrderCents: 0,
      payments: { cash: false, pix: false, credit: false, debit: false, mealVoucher: false },
    });
  });
});

describe('S1. forno-alto do seed, pública', () => {
  it('aberta, 3 bairros, retirada 20–30, mínimo 2000 e os 5 pagamentos', async () => {
    await devSeed({ appEnv: 'test', storeBaseDomain: 'loja.localhost' });

    const res = await createTestApp().app.request(
      '/api/public/stores/by-host/forno-alto.loja.localhost',
    );

    expect(res.status).toBe(200);
    const store = PublicStore.parse(await res.json());
    const unit = store.units[0]!;
    expect(unit).toMatchObject({
      isOpen: true,
      status: { open: true, paused: false },
      delivery: { mode: 'neighborhoods', feeCents: null, minutes: { min: 45, max: 70 } },
      pickup: { enabled: true, minutes: { min: 20, max: 30 } },
      minOrderCents: 2000,
      payments: { cash: true, pix: true, credit: true, debit: true, mealVoucher: true },
    });
    expect(unit.delivery.neighborhoods.map((n) => [n.name, n.feeCents])).toEqual([
      ['Centro', 300],
      ['Jardim', 600],
      ['Vila Nova', 900],
    ]);
    expect(unit.week).toHaveLength(7);
  });
});

describe('S2. GET /operation traz o status do GET da unidade', () => {
  it('os dois são iguais', async () => {
    const { tenantId, unitId, send, getUnit } = await setup();
    await openAllWeek(tenantId, unitId);
    await send('POST', '/close');

    const operation = UnitOperation.parse(await (await send('GET', '/operation')).json());

    expect(operation.status).toEqual((await getUnit()).status);
    expect(operation.status).toMatchObject({ open: false, paused: true });
  });
});
