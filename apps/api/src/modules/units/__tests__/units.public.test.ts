// Leitura pública da loja (spec 000, seção 15: U6).
import { DEFAULT_THEME } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { createTenant, createUnitRaw } from '../../../../test/factories.js';
import { createTestApp } from '../../../../test/http.js';
import { errorCode, suspendTenant } from '../../../platform/auth/__tests__/helpers.js';
import { tenantDomainsRepo } from '../../../platform/db/global-repos/tenant-domains.repo.js';
import { openAllWeek } from './fixtures.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { newId } from '../../../platform/ids.js';

async function store(...unitNames: string[]) {
  const tenant = await createTenant();
  const host = `${tenant.slug}.loja.localhost`;
  await tenantDomainsRepo.insert({ host, tenantId: tenant.id, kind: 'platform' });
  const unitIds = [];
  for (const name of unitNames) unitIds.push(await createUnitRaw(tenant.id, name));
  return { tenant, host, unitIds };
}

// Unidade sem turno e sem configuração (O14): fechada, entrega desligada, nada ligado.
const NO_OPERATION = {
  delivery: { mode: 'off', feeCents: null, neighborhoods: [], minutes: null },
  pickup: { enabled: false, minutes: null },
  minOrderCents: 0,
  payments: { cash: false, pix: false, credit: false, debit: false, mealVoucher: false },
};
const CLOSED = {
  isOpen: false,
  status: {
    open: false,
    paused: false,
    closesAt: null,
    opensAt: null,
    timeZone: 'America/Sao_Paulo',
  },
  week: [],
  ...NO_OPERATION,
};
// Aberta pelo turno de 24 h: o fim do turno depende do relógio do banco.
const OPEN = {
  isOpen: true,
  status: {
    open: true,
    paused: false,
    closesAt: expect.any(String) as string,
    opensAt: null,
    timeZone: 'America/Sao_Paulo',
  },
  week: expect.any(Array) as unknown[],
  ...NO_OPERATION,
};

// Sem cookie e sem Origin: é o que um visitante manda.
const getStore = (host: string) =>
  createTestApp().app.request(`/api/public/stores/by-host/${host}`);

describe('U6. loja pelo host', () => {
  it('host conhecido → nome da loja e só as unidades daquele tenant, por nome', async () => {
    const { tenant, host, unitIds } = await store('Centro', 'Aeroporto');
    await openAllWeek(tenant.id, unitIds[0]!);
    await store('De outra loja');
    await withTenant({ tenantId: tenant.id, accountId: null }, (tx) =>
      tx
        .updateTable('units')
        .set({ phone: '11987654321', addressLine: 'Rua A, 1' })
        .where('id', '=', unitIds[0]!)
        .execute(),
    );

    const res = await getStore(host);

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      storeName: tenant.name,
      appearance: { theme: DEFAULT_THEME, logoUrl: null, coverUrl: null },
      featuredCoupon: null,
      units: [
        {
          id: unitIds[1],
          name: 'Aeroporto',
          phone: null,
          addressLine: null,
          city: null,
          state: null,
          ...CLOSED,
        },
        {
          id: unitIds[0],
          name: 'Centro',
          phone: '11987654321',
          addressLine: 'Rua A, 1',
          city: null,
          state: null,
          ...OPEN,
        },
      ],
    });
  });

  it('a resposta não tem nenhum campo fora do PublicStore', async () => {
    const { host } = await store('Matriz');

    const raw = (await (await getStore(host)).json()) as { units: object[] };

    expect(Object.keys(raw).sort()).toEqual(['appearance', 'featuredCoupon', 'storeName', 'units']);
    expect(Object.keys(raw.units[0]!).sort()).toEqual([
      'addressLine',
      'city',
      'delivery',
      'id',
      'isOpen',
      'minOrderCents',
      'name',
      'payments',
      'phone',
      'pickup',
      'state',
      'status',
      'week',
    ]);
  });

  it('o bairro com contorno não vaza o contorno na loja (spec 028)', async () => {
    const { tenant, host, unitIds } = await store('Centro');
    const ring = [
      [-46.6, -23.5],
      [-46.5, -23.5],
      [-46.5, -23.4],
      [-46.6, -23.5],
    ];
    await withTenant({ tenantId: tenant.id, accountId: null }, async (tx) => {
      await tx
        .insertInto('unitSettings')
        .values({ tenantId: tenant.id, unitId: unitIds[0]!, deliveryMode: 'neighborhoods' })
        .execute();
      await tx
        .insertInto('unitNeighborhoods')
        .values({
          id: newId(),
          tenantId: tenant.id,
          unitId: unitIds[0]!,
          name: 'Centro',
          feeCents: 500,
          area: JSON.stringify({ type: 'Polygon', coordinates: [ring] }) as never,
          areaSource: 'ibge',
          ibgeCode: '4106902001',
        })
        .execute();
    });

    const text = await (await getStore(host)).text();
    const raw = JSON.parse(text) as { units: { delivery: { neighborhoods: object[] } }[] };

    expect(raw.units[0]!.delivery.neighborhoods).toEqual([
      { id: expect.any(String) as string, name: 'Centro', feeCents: 500 },
    ]);
    expect(text).not.toContain('area');
    expect(text).not.toContain('Polygon');
    expect(text).not.toContain('4106902001');
  });

  it('a unidade com endereço expõe cidade e UF, para o checkout (spec 025)', async () => {
    const { tenant, host, unitIds } = await store('Centro');
    await withTenant({ tenantId: tenant.id, accountId: null }, (tx) =>
      tx
        .updateTable('units')
        .set({
          postalCode: '01310100',
          street: 'Avenida Paulista',
          streetNumber: '1000',
          district: 'Bela Vista',
          city: 'São Paulo',
          state: 'SP',
        })
        .where('id', '=', unitIds[0]!)
        .execute(),
    );

    const raw = (await (await getStore(host)).json()) as { units: object[] };

    expect(raw.units[0]).toMatchObject({ city: 'São Paulo', state: 'SP' });
  });

  it('loja sem unidades → lista vazia', async () => {
    const { host } = await store();

    await expect((await getStore(host)).json()).resolves.toMatchObject({ units: [] });
  });

  it('host desconhecido e tenant suspenso → o mesmo 404', async () => {
    const { tenant, host } = await store('Matriz');
    await suspendTenant(tenant.id);

    const bodyOf = async (res: Response) => {
      expect(res.status).toBe(404);
      const { requestId, ...body } = (await res.json()) as Record<string, unknown>;
      expect(requestId).toBeDefined();
      return body;
    };
    const unknown = await bodyOf(await getStore('nao-existe.loja.localhost'));
    const suspended = await bodyOf(await getStore(host));

    expect(suspended).toEqual(unknown);
  });
});

describe('host inválido → 400', () => {
  it.each<[string, string]>([
    ['com porta', 'forno-alto.loja.localhost:9002'],
    ['com porta codificada', 'forno-alto.loja.localhost%3A9002'],
    ['com maiúsculas', 'Forno-Alto.loja.localhost'],
    ['com sublinhado', 'forno_alto.loja.localhost'],
    ['com espaço', 'forno%20alto'],
    ['com rótulo vazio', 'forno-alto..localhost'],
    ['com 254 caracteres', 'a'.repeat(254)],
  ])('%s', async (_name, host) => {
    const res = await getStore(host);

    expect(res.status).toBe(400);
    await expect(errorCode(res)).resolves.toBe('validation_failed');
  });

  it('253 caracteres ainda são aceitos pela validação', async () => {
    expect((await getStore('a'.repeat(253))).status).toBe(404);
  });
});

describe('cache', () => {
  it('a loja pode ficar em cache por 10 s', async () => {
    const { host } = await store('Matriz');

    expect((await getStore(host)).headers.get('cache-control')).toBe('public, max-age=10');
  });

  it('o 404 não vai para o cache', async () => {
    expect((await getStore('nao-existe.loja.localhost')).headers.get('cache-control')).toBeNull();
  });
});
