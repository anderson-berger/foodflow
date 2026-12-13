// Funcionamento da unidade pela API (spec 005, 13.3; tarefa 005/T04: O1 a O6, O12, O14, P1 a P3).
import { UnitOperation, type GeoPolygon, type PutUnitSettingsInput } from '@foodflow/contracts';
import { crc16, pixPayload } from '@foodflow/pix';
import { describe, expect, it, vi } from 'vitest';
import { authApp, errorCode } from '../../../platform/auth/__tests__/helpers.js';
import { geoNeighborhoodsRepo } from '../../../platform/db/global-repos/geo-neighborhoods.repo.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { newId } from '../../../platform/ids.js';
import { signInMember, tenantWithUnit } from './fixtures.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

const KEY = '123e4567-e12b-12d1-a456-426655440000';

const settings = (overrides: Partial<PutUnitSettingsInput> = {}): PutUnitSettingsInput => ({
  version: 0,
  deliveryMode: 'fixed',
  deliveryFeeCents: 500,
  pickupEnabled: false,
  minOrderCents: 0,
  deliveryMinutes: { min: 40, max: 60 },
  pickupMinutes: null,
  payments: { cash: true, pix: false, credit: false, debit: false, mealVoucher: false },
  pix: null,
  autoCancelMinutes: null,
  ...overrides,
});

const PIX: NonNullable<PutUnitSettingsInput['pix']> = {
  keyType: 'random',
  key: KEY,
  merchantName: 'Forno Alto',
  merchantCity: 'Sao Paulo',
};

/** Curitiba e uma cidade qualquer de SC, na lista de municípios do IBGE. */
const CITY = '4106902';

/** O IBGE de mentira: municípios por UF e o WFS de bairros. Guarda as URLs chamadas. */
function ibgeFetch(wfs: unknown = { features: [] }) {
  const calls: string[] = [];
  const fake = (input: string | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.includes('/estados/PR/municipios')) {
      return Promise.resolve(Response.json([{ id: 4106902, nome: 'Curitiba' }]));
    }
    if (url.includes('/estados/SC/municipios')) {
      return Promise.resolve(Response.json([{ id: 4205407, nome: 'Florianópolis' }]));
    }
    if (url.includes('geoservicos.ibge.gov.br')) return Promise.resolve(Response.json(wfs));
    return Promise.reject(new Error('url inesperada'));
  };
  return { fake: fake as unknown as typeof fetch, calls };
}

async function setup(wfs?: unknown) {
  const ibge = ibgeFetch(wfs);
  const app = authApp({ fetch: ibge.fake });
  const { tenantId, unitId } = await tenantWithUnit();
  const cookie = await signInMember(app, tenantId, 'owner');
  const base = `/staff/units/${unitId}`;
  const send = (method: 'GET' | 'POST' | 'PUT' | 'PATCH', path: string, body?: unknown) =>
    app.request(`${base}${path}`, { method, cookie, ...(body === undefined ? {} : { body }) });
  const operation = async () => UnitOperation.parse(await (await send('GET', '/operation')).json());
  const addNeighborhood = async (name: string, active = true) => {
    const res = await send('POST', '/neighborhoods', { name, feeCents: 300, cityIbgeCode: CITY });
    const created = (await res.json()) as { id: string; version: number };
    if (!active) await send('PATCH', `/neighborhoods/${created.id}`, { version: 1, active: false });
    return created;
  };
  return { tenantId, unitId, send, operation, addNeighborhood, ibge };
}

describe('O14. unidade nova', () => {
  it('GET /operation: sem turnos, version 0, entrega off, nada ligado, sem bairros', async () => {
    const { send, operation } = await setup();
    const res = await send('GET', '/operation');
    expect(res.status).toBe(200);
    const body = await operation();
    expect(body).toEqual({
      status: {
        open: false,
        paused: false,
        closesAt: null,
        opensAt: null,
        timeZone: 'America/Sao_Paulo',
      },
      shifts: [],
      settings: {
        deliveryMode: 'off',
        deliveryFeeCents: null,
        pickupEnabled: false,
        minOrderCents: 0,
        deliveryMinutes: null,
        pickupMinutes: null,
        payments: { cash: false, pix: false, credit: false, debit: false, mealVoucher: false },
        pix: null,
        autoCancelMinutes: null,
        version: 0,
        createdAt: null,
        updatedAt: null,
      },
      neighborhoods: [],
    });
  });
});

describe('O1. turnos', () => {
  it('sexta 18–22 e sexta 21–23 → 422 shifts_invalid com overlap', async () => {
    const { send } = await setup();
    const res = await send('PUT', '/shifts', {
      shifts: [
        { weekday: 5, opensAt: 1080, closesAt: 1320 },
        { weekday: 5, opensAt: 1260, closesAt: 1380 },
      ],
    });
    expect(res.status).toBe(422);
    const body = (await res.json()) as { error: { code: string; details: unknown } };
    expect(body.error.code).toBe('shifts_invalid');
    expect(body.error.details).toEqual([{ path: 'shifts', issue: 'overlap' }]);
  });

  it('O1b. almoço e jantar → 200 com os dois; depois [] → 200 com nenhum', async () => {
    const { send, operation } = await setup();
    const lunch = { weekday: 1, opensAt: 660, closesAt: 840 };
    const dinner = { weekday: 1, opensAt: 1080, closesAt: 1380 };

    const first = await send('PUT', '/shifts', { shifts: [dinner, lunch] });
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual([lunch, dinner]);
    expect((await operation()).shifts).toEqual([lunch, dinner]);

    const second = await send('PUT', '/shifts', { shifts: [] });
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual([]);
    expect((await operation()).shifts).toEqual([]);
  });
});

describe('O2. modo de atendimento', () => {
  it('off e retirada desligada → 422 no_fulfillment_mode', async () => {
    const { send } = await setup();
    const res = await send(
      'PUT',
      '/settings',
      settings({ deliveryMode: 'off', deliveryFeeCents: null, deliveryMinutes: null }),
    );
    expect(res.status).toBe(422);
    expect(await errorCode(res)).toBe('no_fulfillment_mode');
  });

  it('O2b. modo neighborhoods sem bairro ativo → 422 no_fulfillment_mode', async () => {
    const { send, addNeighborhood } = await setup();
    const body = settings({ deliveryMode: 'neighborhoods', deliveryFeeCents: null });
    const none = await send('PUT', '/settings', body);
    expect(none.status).toBe(422);
    expect(await errorCode(none)).toBe('no_fulfillment_mode');

    await addNeighborhood('Centro', false);
    const inactive = await send('PUT', '/settings', body);
    expect(inactive.status).toBe(422);
    expect(await errorCode(inactive)).toBe('no_fulfillment_mode');
  });

  it('O2c. fixed sem taxa e off com taxa → 400', async () => {
    const { send } = await setup();
    const fixedNoFee = await send('PUT', '/settings', settings({ deliveryFeeCents: null }));
    expect(fixedNoFee.status).toBe(400);
    const offWithFee = await send(
      'PUT',
      '/settings',
      settings({ deliveryMode: 'off', deliveryFeeCents: 500, pickupEnabled: true }),
    );
    expect(offWithFee.status).toBe(400);
  });
});

describe('O3. Pix', () => {
  it('ligado com pix null e com CPF 123.456.789-00 → 422 pix_key_invalid', async () => {
    const { send } = await setup();
    const payments = { cash: false, pix: true, credit: false, debit: false, mealVoucher: false };

    const noKey = await send('PUT', '/settings', settings({ payments, pix: null }));
    expect(noKey.status).toBe(422);
    expect(await errorCode(noKey)).toBe('pix_key_invalid');

    const badCpf = await send(
      'PUT',
      '/settings',
      settings({
        payments,
        pix: { keyType: 'cpf', key: '123.456.789-00', merchantName: 'Loja', merchantCity: 'Rio' },
      }),
    );
    expect(badCpf.status).toBe(422);
    expect(await errorCode(badCpf)).toBe('pix_key_invalid');
  });

  it('O3b. telefone (11) 98765-4321 → 200, chave gravada +5511987654321', async () => {
    const { send, operation } = await setup();
    const res = await send(
      'PUT',
      '/settings',
      settings({
        payments: { cash: false, pix: true, credit: false, debit: false, mealVoucher: false },
        pix: {
          keyType: 'phone',
          key: '(11) 98765-4321',
          merchantName: 'Loja',
          merchantCity: 'Rio',
        },
      }),
    );
    expect(res.status).toBe(200);
    expect((await operation()).settings.pix?.key).toBe('+5511987654321');
  });

  it('sem o Pix ligado, o pix preenchido é gravado', async () => {
    const { send, operation } = await setup();
    const res = await send('PUT', '/settings', settings({ pix: { ...PIX, keyType: 'random' } }));
    expect(res.status).toBe(200);
    expect((await operation()).settings.pix).toEqual(PIX);
  });
});

describe('O4. pagamento', () => {
  it('os 5 desligados → 422 no_payment_method', async () => {
    const { send } = await setup();
    const res = await send(
      'PUT',
      '/settings',
      settings({
        payments: { cash: false, pix: false, credit: false, debit: false, mealVoucher: false },
      }),
    );
    expect(res.status).toBe(422);
    expect(await errorCode(res)).toBe('no_payment_method');
  });
});

describe('O5. nome de bairro', () => {
  it('"Jardim" e depois "jardím" → 422 neighborhood_duplicated', async () => {
    const { send } = await setup();
    expect(
      (await send('POST', '/neighborhoods', { name: 'Jardim', feeCents: 300, cityIbgeCode: CITY }))
        .status,
    ).toBe(201);
    const res = await send('POST', '/neighborhoods', {
      name: 'jardím',
      feeCents: 300,
      cityIbgeCode: CITY,
    });
    expect(res.status).toBe(422);
    expect(await errorCode(res)).toBe('neighborhood_duplicated');
  });

  it('um "Centro" inativo e depois "centro" → 422, e o PATCH de nome repetido também', async () => {
    const { send, addNeighborhood } = await setup();
    await addNeighborhood('Centro', false);
    const res = await send('POST', '/neighborhoods', {
      name: 'centro',
      feeCents: 300,
      cityIbgeCode: CITY,
    });
    expect(res.status).toBe(422);
    expect(await errorCode(res)).toBe('neighborhood_duplicated');

    const other = await addNeighborhood('Vila');
    const patch = await send('PATCH', `/neighborhoods/${other.id}`, { version: 1, name: 'CENTRO' });
    expect(patch.status).toBe(422);
    expect(await errorCode(patch)).toBe('neighborhood_duplicated');
  });

  it('o bairro nasce ativo, no fim da lista', async () => {
    const { send, operation } = await setup();
    await send('POST', '/neighborhoods', { name: 'B', feeCents: 100, cityIbgeCode: CITY });
    const res = await send('POST', '/neighborhoods', {
      name: 'A',
      feeCents: 200,
      cityIbgeCode: CITY,
    });
    expect(res.status).toBe(201);
    const names = (await operation()).neighborhoods.map((n) => [n.name, n.sort, n.active]);
    expect(names).toEqual([
      ['B', 0, true],
      ['A', 1, true],
    ]);
  });
});

describe('O6. último bairro ativo', () => {
  it('no modo neighborhoods, desativar → 422 no_fulfillment_mode', async () => {
    const { send, addNeighborhood } = await setup();
    const centro = await addNeighborhood('Centro');
    const put = await send(
      'PUT',
      '/settings',
      settings({ deliveryMode: 'neighborhoods', deliveryFeeCents: null }),
    );
    expect(put.status).toBe(200);

    const res = await send('PATCH', `/neighborhoods/${centro.id}`, { version: 1, active: false });
    expect(res.status).toBe(422);
    expect(await errorCode(res)).toBe('no_fulfillment_mode');
  });

  it('no modo fixed, desativar é aceito', async () => {
    const { send, addNeighborhood } = await setup();
    const centro = await addNeighborhood('Centro');
    expect((await send('PUT', '/settings', settings())).status).toBe(200);

    const res = await send('PATCH', `/neighborhoods/${centro.id}`, { version: 1, active: false });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ active: false, version: 2 });
  });
});

describe('O11. contorno do bairro (spec 028)', () => {
  const ring = [
    [-46.6, -23.5],
    [-46.5, -23.5],
    [-46.5, -23.4],
    [-46.6, -23.5],
  ];
  const area = { type: 'Polygon', coordinates: [ring] };

  it('grava com origem drawn, devolve na operação e apaga com null', async () => {
    const { send, addNeighborhood, operation } = await setup();
    const centro = await addNeighborhood('Centro');

    const res = await send('PATCH', `/neighborhoods/${centro.id}`, { version: 1, area });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ area, areaSource: 'drawn', version: 2 });
    expect((await operation()).neighborhoods[0]).toMatchObject({ area, areaSource: 'drawn' });

    const cleared = await send('PATCH', `/neighborhoods/${centro.id}`, { version: 2, area: null });
    expect(await cleared.json()).toMatchObject({ area: null, areaSource: null, version: 3 });
  });

  it('bairro novo nasce sem contorno', async () => {
    const { addNeighborhood, operation } = await setup();
    await addNeighborhood('Centro');
    expect((await operation()).neighborhoods[0]).toMatchObject({ area: null, areaSource: null });
  });

  it.each([
    ['anel aberto', { type: 'Polygon', coordinates: [ring.slice(0, 3)] }],
    ['outro tipo', { type: 'Point', coordinates: [ring] }],
    [
      'mais de 500 pontos',
      {
        type: 'Polygon',
        coordinates: [[...Array.from({ length: 500 }, (_, i) => [-46 + i / 1000, -23]), ring[0]]],
      },
    ],
  ])('contorno inválido (%s) → 400', async (_label, bad) => {
    const { send, addNeighborhood } = await setup();
    const centro = await addNeighborhood('Centro');
    const res = await send('PATCH', `/neighborhoods/${centro.id}`, { version: 1, area: bad });
    expect(res.status).toBe(400);
  });

  it('a origem enviada pelo cliente é ignorada', async () => {
    const { send, addNeighborhood } = await setup();
    const centro = await addNeighborhood('Centro');
    const res = await send('PATCH', `/neighborhoods/${centro.id}`, {
      version: 1,
      area,
      areaSource: 'ibge',
    });
    expect(await res.json()).toMatchObject({ areaSource: 'drawn' });
  });
});

describe('O13. bairro oficial do IBGE (spec 031)', () => {
  const polygon = (x: number): GeoPolygon => ({
    type: 'Polygon',
    coordinates: [
      [
        [x, -25],
        [x + 0.01, -25],
        [x + 0.01, -24.99],
        [x, -25],
      ],
    ],
  });

  const ADDRESS = {
    postalCode: '88010000',
    street: 'Rua Teste',
    streetNumber: '1',
    district: 'Centro',
    city: 'Cidade',
    state: 'SC',
  };

  /** Uma cidade fictícia com 2 bairros, e outra com 1; a unidade fica na primeira. */
  async function cityCase(unitCity: { byCode: boolean }) {
    const ctx = await setup();
    const suffix = String(Math.floor(Math.random() * 900_000) + 100_000);
    const cityCode = `8${suffix}`;
    const otherCode = `7${suffix}`;
    const cityName = `Cidade ${suffix} Única`;
    const row = (city: string, n: number, name: string, nameOfCity: string) => ({
      code: `${city}${String(n).padStart(3, '0')}`,
      cityIbgeCode: city,
      cityName: nameOfCity,
      state: 'SC',
      name,
      area: polygon(-49 + n * 0.1),
    });
    await geoNeighborhoodsRepo.replaceCity(cityCode, [
      row(cityCode, 1, 'Centro', cityName),
      row(cityCode, 2, 'Velho', cityName),
    ]);
    await geoNeighborhoodsRepo.replaceCity(otherCode, [row(otherCode, 1, 'Alheio', 'Outra')]);
    await withTenant({ tenantId: ctx.tenantId, accountId: null }, (tx) =>
      tx
        .updateTable('units')
        .set(
          unitCity.byCode
            ? { ...ADDRESS, cityIbgeCode: cityCode }
            : { ...ADDRESS, city: cityName.toUpperCase().replace('Ú', 'U') },
        )
        .where('id', '=', ctx.unitId)
        .execute(),
    );
    return {
      ...ctx,
      cityCode,
      own: row(cityCode, 1, 'Centro', cityName),
      other: row(otherCode, 1, 'Alheio', 'Outra'),
    };
  }

  it('a rota lista os bairros da cidade pelo código IBGE da unidade', async () => {
    const { send, own } = await cityCase({ byCode: true });
    const res = await send('GET', '/neighborhoods/official');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: { code: string; name: string }[] };
    expect(body.items.map((i) => i.name)).toEqual(['Centro', 'Velho']);
    expect(body.items[0]).toEqual({ code: own.code, name: 'Centro' });
  });

  it('sem código IBGE, acha a cidade pelo nome e UF, sem acento e sem caixa', async () => {
    const { send } = await cityCase({ byCode: false });
    const res = await send('GET', '/neighborhoods/official');
    expect(((await res.json()) as { items: unknown[] }).items).toHaveLength(2);
  });

  it('unidade sem cidade ou cidade sem malha: lista vazia', async () => {
    const { send } = await setup();
    expect(await (await send('GET', '/neighborhoods/official')).json()).toEqual({ items: [] });
  });

  it('criar com ibgeCode copia o contorno e grava a origem ibge', async () => {
    const { send, own, operation, cityCode } = await cityCase({ byCode: true });
    const res = await send('POST', '/neighborhoods', {
      name: 'Centro',
      feeCents: 400,
      cityIbgeCode: cityCode,
      ibgeCode: own.code,
    });
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      area: own.area,
      areaSource: 'ibge',
      ibgeCode: own.code,
    });
    expect((await operation()).neighborhoods[0]).toMatchObject({ ibgeCode: own.code });
  });

  it('trocar o contorno por ibgeCode e depois desenhar apaga o código', async () => {
    const { send, own, cityCode } = await cityCase({ byCode: true });
    const created = (await (
      await send('POST', '/neighborhoods', {
        name: 'Centro',
        feeCents: 300,
        cityIbgeCode: cityCode,
      })
    ).json()) as { id: string };
    const res = await send('PATCH', `/neighborhoods/${created.id}`, {
      version: 1,
      ibgeCode: own.code,
    });
    expect(await res.json()).toMatchObject({ areaSource: 'ibge', ibgeCode: own.code, version: 2 });

    const drawn = await send('PATCH', `/neighborhoods/${created.id}`, {
      version: 2,
      area: polygon(-40),
    });
    expect(await drawn.json()).toMatchObject({ areaSource: 'drawn', ibgeCode: null });
  });

  it('código de outra cidade ou inexistente → 400; área com ibgeCode → 400', async () => {
    const { send, other, own, cityCode } = await cityCase({ byCode: true });
    const created = (await (
      await send('POST', '/neighborhoods', {
        name: 'Centro',
        feeCents: 300,
        cityIbgeCode: cityCode,
      })
    ).json()) as { id: string };
    const patch = (body: object) => send('PATCH', `/neighborhoods/${created.id}`, body);

    expect((await patch({ version: 1, ibgeCode: other.code })).status).toBe(400);
    expect((await patch({ version: 1, ibgeCode: '0000000000' })).status).toBe(400);
    expect((await patch({ version: 1, ibgeCode: own.code, area: polygon(-40) })).status).toBe(400);
    const post = await send('POST', '/neighborhoods', {
      name: 'Alheio',
      feeCents: 100,
      cityIbgeCode: cityCode,
      ibgeCode: other.code,
    });
    expect(post.status).toBe(400);
  });
});

describe('O12. prévia do Pix', () => {
  it('com a chave gravada: o payload é o do pixPayload e o CRC confere', async () => {
    const { send } = await setup();
    const payments = { cash: true, pix: true, credit: false, debit: false, mealVoucher: false };
    expect((await send('PUT', '/settings', settings({ payments, pix: PIX }))).status).toBe(200);

    const res = await send('POST', '/pix-preview', { amountCents: 100 });
    expect(res.status).toBe(200);
    const { payload } = (await res.json()) as { payload: string };
    expect(payload).toBe(
      pixPayload({
        key: KEY,
        merchantName: 'Forno Alto',
        merchantCity: 'Sao Paulo',
        amountCents: 100,
      }),
    );
    expect(payload.slice(-4)).toBe(crc16(payload.slice(0, -4)));
    expect(payload).toContain('54041.00');
  });

  it('O12b. sem Pix gravado → 422 pix_not_configured', async () => {
    const { send } = await setup();
    const none = await send('POST', '/pix-preview', { amountCents: 100 });
    expect(none.status).toBe(422);
    expect(await errorCode(none)).toBe('pix_not_configured');

    // Com configurações, mas sem a chave.
    await send('PUT', '/settings', settings());
    const noKey = await send('POST', '/pix-preview', { amountCents: 100 });
    expect(await errorCode(noKey)).toBe('pix_not_configured');
  });
});

describe('N3 e N4. cancelamento automático', () => {
  it('N3. 4, 61 e 2,5 → 400', async () => {
    const { send } = await setup();
    for (const autoCancelMinutes of [4, 61, 2.5]) {
      const res = await send('PUT', '/settings', settings({ autoCancelMinutes }));
      expect(res.status).toBe(400);
    }
  });

  it('N4. 15 e depois null: o GET devolve o valor e a coluna acompanha', async () => {
    const { send, operation, tenantId, unitId } = await setup();
    const column = () =>
      withTenant({ tenantId, accountId: null }, (tx) =>
        tx
          .selectFrom('unitSettings')
          .select('autoCancelMinutes')
          .where('unitId', '=', unitId)
          .executeTakeFirstOrThrow(),
      );

    const on = await send('PUT', '/settings', settings({ autoCancelMinutes: 15 }));
    expect(on.status).toBe(200);
    expect((await operation()).settings.autoCancelMinutes).toBe(15);
    expect((await column()).autoCancelMinutes).toBe(15);

    const off = await send('PUT', '/settings', settings({ version: 1, autoCancelMinutes: null }));
    expect(off.status).toBe(200);
    expect((await operation()).settings.autoCancelMinutes).toBeNull();
    expect((await column()).autoCancelMinutes).toBeNull();
  });
});

describe('P1 a P3', () => {
  it('P1. PUT /settings com version 0 duas vezes → a segunda dá 409', async () => {
    const { send } = await setup();
    const first = await send('PUT', '/settings', settings());
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ version: 1 });
    const second = await send('PUT', '/settings', settings());
    expect(second.status).toBe(409);
    expect(await errorCode(second)).toBe('version_conflict');

    // Com a versão certa, grava e sobe.
    const third = await send('PUT', '/settings', settings({ version: 1, minOrderCents: 2000 }));
    expect(await third.json()).toMatchObject({ version: 2, minOrderCents: 2000 });
    const stale = await send('PUT', '/settings', settings({ version: 1 }));
    expect(stale.status).toBe(409);
  });

  it('P2. reordenar com um a menos → 422 order_mismatch; certo → sort = posição e version igual', async () => {
    const { send, addNeighborhood, operation } = await setup();
    const a = await addNeighborhood('A');
    const b = await addNeighborhood('B');
    const c = await addNeighborhood('C');

    const short = await send('PUT', '/neighborhoods/order', { ids: [c.id, b.id] });
    expect(short.status).toBe(422);
    expect(await errorCode(short)).toBe('order_mismatch');
    const foreign = await send('PUT', '/neighborhoods/order', { ids: [c.id, b.id, newId()] });
    expect(await errorCode(foreign)).toBe('order_mismatch');

    const ok = await send('PUT', '/neighborhoods/order', { ids: [c.id, a.id, b.id] });
    expect(ok.status).toBe(200);
    const list = (await ok.json()) as { id: string; sort: number; version: number }[];
    expect(list.map((n) => [n.id, n.sort, n.version])).toEqual([
      [c.id, 0, 1],
      [a.id, 1, 1],
      [b.id, 2, 1],
    ]);
    expect((await operation()).neighborhoods.map((n) => n.id)).toEqual([c.id, a.id, b.id]);
  });

  it('P3. o 201º bairro → 422 catalog_limit_reached', async () => {
    const { tenantId, unitId, send } = await setup();
    await withTenant({ tenantId, accountId: null }, (tx) =>
      tx
        .insertInto('unitNeighborhoods')
        .values(
          Array.from({ length: 200 }, (_, i) => ({
            id: newId(),
            tenantId,
            unitId,
            name: `Bairro ${i}`,
            feeCents: 100,
            sort: i,
          })),
        )
        .execute(),
    );
    const res = await send('POST', '/neighborhoods', {
      name: 'Um a mais',
      feeCents: 100,
      cityIbgeCode: CITY,
    });
    expect(res.status).toBe(422);
    expect(await errorCode(res)).toBe('catalog_limit_reached');
  });
});

describe('O16. cidades e seleção (spec 032)', () => {
  const wfs = (code: string, names: string[]) => ({
    type: 'FeatureCollection',
    features: names.map((name, i) => ({
      type: 'Feature',
      properties: {
        cd_bairro: `${code}${String(i + 1).padStart(3, '0')}`,
        nm_bairro: name,
        cd_mun: code,
        nm_mun: 'Curitiba',
        sigla_uf: 'PR',
      },
      geometry: {
        type: 'MultiPolygon',
        coordinates: [
          [
            [
              [-49.3, -25.4],
              [-49.29, -25.4],
              [-49.29, -25.39],
              [-49.3, -25.4],
            ],
          ],
        ],
      },
    })),
  });

  const post = (send: Awaited<ReturnType<typeof setup>>['send'], body: object) =>
    send('POST', '/neighborhoods', { feeCents: 300, cityIbgeCode: CITY, ...body });

  it('cidade inteira: grava nome, UF e cidade vindos do IBGE, sem contorno', async () => {
    const { send, operation } = await setup();
    const res = await post(send, { kind: 'city', name: 'qualquer', feeCents: 800 });
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      kind: 'city',
      name: 'Curitiba',
      cityIbgeCode: CITY,
      cityName: 'Curitiba',
      state: 'PR',
      area: null,
      feeCents: 800,
    });
    expect((await operation()).neighborhoods).toHaveLength(1);
  });

  it('código de cidade inexistente ou de UF desconhecida → 400', async () => {
    const { send } = await setup();
    expect((await post(send, { name: 'X', cityIbgeCode: '4199999' })).status).toBe(400);
    expect((await post(send, { name: 'X', cityIbgeCode: '9999999' })).status).toBe(400);
  });

  it('a lista de municípios vem do cache na segunda criação', async () => {
    const { send, ibge } = await setup();
    await post(send, { name: 'A' });
    await post(send, { name: 'B' });
    expect(
      ibge.calls.filter((u) => u.includes('/estados/PR/municipios')).length,
    ).toBeLessThanOrEqual(1);
  });

  it('"um ou outro": ativar um modo desativa o outro na mesma cidade', async () => {
    const { send, operation } = await setup();
    const hood = (await (await post(send, { name: 'Centro' })).json()) as { id: string };
    const city = await post(send, { kind: 'city', name: 'x' });
    expect(city.status).toBe(201);
    let rows = (await operation()).neighborhoods;
    expect(rows.find((r) => r.id === hood.id)?.active).toBe(false);
    expect(rows.find((r) => r.kind === 'city')?.active).toBe(true);

    // Reativar o bairro desativa a cidade inteira.
    const back = await send('PATCH', `/neighborhoods/${hood.id}`, { version: 2, active: true });
    expect(back.status).toBe(200);
    rows = (await operation()).neighborhoods;
    expect(rows.find((r) => r.id === hood.id)?.active).toBe(true);
    expect(rows.find((r) => r.kind === 'city')?.active).toBe(false);
  });

  it('loja de uma cidade só troca bairros, cidade inteira, bairros sem no_fulfillment_mode', async () => {
    const { send, operation } = await setup();
    const hood = (await (await post(send, { name: 'Centro' })).json()) as { id: string };
    const put = await send(
      'PUT',
      '/settings',
      settings({ deliveryMode: 'neighborhoods', deliveryFeeCents: null }),
    );
    expect(put.status).toBe(200);
    expect((await post(send, { kind: 'city', name: 'x' })).status).toBe(201);
    const back = await send('PATCH', `/neighborhoods/${hood.id}`, { version: 2, active: true });
    expect(back.status).toBe(200);
    const rows = (await operation()).neighborhoods;
    expect(rows.filter((r) => r.active)).toHaveLength(1);
  });

  it('o mesmo nome em duas cidades é aceito; na mesma cidade, 422', async () => {
    const { send } = await setup();
    expect((await post(send, { name: 'Centro' })).status).toBe(201);
    expect((await post(send, { name: 'Centro', cityIbgeCode: '4205407' })).status).toBe(201);
    const again = await post(send, { name: 'centro' });
    expect(again.status).toBe(422);
    expect(await errorCode(again)).toBe('neighborhood_duplicated');
  });

  it('carga na hora: a primeira consulta vai ao WFS, a segunda não; cidade vazia também é marcada', async () => {
    const code = `8${String(Math.floor(Math.random() * 900_000) + 100_000)}`;
    const { send, ibge } = await setup(wfs(code, ['Centro', 'Batel']));
    const first = await send('GET', `/neighborhoods/official?city=${code}`);
    expect((await first.json()) as { items: unknown[] }).toMatchObject({
      items: [{ name: 'Batel' }, { name: 'Centro' }],
    });
    const wfsCalls = () => ibge.calls.filter((u) => u.includes('geoservicos')).length;
    expect(wfsCalls()).toBe(1);
    await send('GET', `/neighborhoods/official?city=${code}`);
    expect(wfsCalls()).toBe(1);

    const empty = `7${String(Math.floor(Math.random() * 900_000) + 100_000)}`;
    const none = await send('GET', `/neighborhoods/official?city=${empty}`);
    expect(await none.json()).toEqual({ items: [] });
    await send('GET', `/neighborhoods/official?city=${empty}`);
    expect(wfsCalls()).toBe(2);
  });

  it('IBGE fora do ar na carga → 503 geocode_unavailable', async () => {
    const app = authApp({ fetch: () => Promise.reject(new Error('fora')) });
    const { tenantId, unitId } = await tenantWithUnit();
    const cookie = await signInMember(app, tenantId, 'owner');
    const code = `6${String(Math.floor(Math.random() * 900_000) + 100_000)}`;
    const res = await app.request(`/staff/units/${unitId}/neighborhoods/official?city=${code}`, {
      cookie,
    });
    expect(res.status).toBe(503);
    expect(await errorCode(res)).toBe('geocode_unavailable');
  });
});
