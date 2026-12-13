// O bairro pelo ponto do endereço (spec 030). Nenhum teste chama a rede: o fetch é falso.
import { describe, expect, it, vi } from 'vitest';
import { createTenant, createUnitRaw } from '../../../../test/factories.js';
import { authApp, errorCode, randomIp } from '../../../platform/auth/__tests__/helpers.js';
import { tenantDomainsRepo } from '../../../platform/db/global-repos/tenant-domains.repo.js';
import { withTenant } from '../../../platform/db/with-tenant.js';
import { newId } from '../../../platform/ids.js';

vi.setConfig({ testTimeout: 30_000 });

type Reply = { body?: unknown } | Error;

function fakeFetch(reply: Reply) {
  const calls: string[] = [];
  const fn = vi.fn((url: string) => {
    calls.push(url);
    if (reply instanceof Error) return Promise.reject(reply);
    return Promise.resolve(new Response(JSON.stringify(reply.body ?? {}), { status: 200 }));
  });
  return { fetch: fn as unknown as typeof fetch, calls };
}

// O Nominatim devolve o ponto (-22.9, -47.06): lat -22.9, lng -47.06.
const FOUND = { body: [{ lat: '-22.9', lon: '-47.06' }] };
const square = (lng: number, lat: number, size = 0.1) => ({
  type: 'Polygon',
  coordinates: [
    [
      [lng, lat],
      [lng + size, lat],
      [lng + size, lat + size],
      [lng, lat + size],
      [lng, lat],
    ],
  ],
});
const AROUND = square(-47.1, -22.95); // contém (-47.06, -22.9)
const FAR = square(-40, -10);

async function store(areas: { name: string; area: unknown; active?: boolean }[]) {
  const tenant = await createTenant();
  const host = `${tenant.slug}.loja.localhost`;
  await tenantDomainsRepo.insert({ host, tenantId: tenant.id, kind: 'platform' });
  const unitId = await createUnitRaw(tenant.id, 'Centro');
  const ids: string[] = [];
  await withTenant({ tenantId: tenant.id, accountId: null }, async (tx) => {
    for (const a of areas) {
      const id = newId();
      ids.push(id);
      await tx
        .insertInto('unitNeighborhoods')
        .values({
          id,
          tenantId: tenant.id,
          unitId,
          name: a.name,
          feeCents: 500,
          active: a.active ?? true,
          ...(a.area
            ? { area: JSON.stringify(a.area) as never, areaSource: 'drawn' as const }
            : {}),
        })
        .execute();
    }
  });
  return { host, unitId, ids };
}

let seq = 0;
let minute = 0;
/** Cada app tem o próprio instante: a cota global de 1 por segundo vive no banco. */
function newApp(fetchFn: typeof fetch) {
  const app = authApp({ fetch: fetchFn });
  app.clock.current = new Date(Date.UTC(2026, 5, 1, 0, 0, 0) + ++minute * 60_000 * 2);
  return app;
}
const ask = (
  app: ReturnType<typeof authApp>,
  host: string,
  unitId: string,
  { ip = randomIp(), number = String(Date.now() * 1000 + (seq++ % 1000)) } = {},
) =>
  app.request(
    `/public/stores/by-host/${host}/delivery-area?unitId=${unitId}&street=Rua%20A&number=${number}&city=Campinas&state=SP`,
    { ip },
  );

describe('GET /public/stores/by-host/:host/delivery-area', () => {
  it('ponto dentro de um contorno: devolve o id do bairro, sem ponto nem contorno', async () => {
    const { host, unitId, ids } = await store([
      { name: 'Longe', area: FAR },
      { name: 'Centro', area: AROUND },
    ]);
    const f = fakeFetch(FOUND);
    const app = newApp(f.fetch);

    const res = await ask(app, host, unitId);

    expect(res.status).toBe(200);
    const raw = await res.text();
    expect(JSON.parse(raw)).toEqual({ match: ids[1] });
    expect(raw).not.toMatch(/lat|lng|coordinates/);
  });

  it('ponto fora de todos os contornos: outside', async () => {
    const { host, unitId } = await store([{ name: 'Longe', area: FAR }]);
    const app = newApp(fakeFetch(FOUND).fetch);

    const res = await ask(app, host, unitId);

    expect(await res.json()).toEqual({ outside: true });
  });

  it('sem nenhum contorno: unknown, sem chamar o Nominatim', async () => {
    const { host, unitId } = await store([{ name: 'Sem contorno', area: null }]);
    const f = fakeFetch(FOUND);
    const app = newApp(f.fetch);

    const res = await ask(app, host, unitId);

    expect(await res.json()).toEqual({ unknown: true });
    expect(f.calls).toHaveLength(0);
  });

  it('Nominatim fora do ar: unknown, e não 503', async () => {
    const { host, unitId } = await store([{ name: 'Centro', area: AROUND }]);
    const app = newApp(fakeFetch(new Error('fora')).fetch);

    const res = await ask(app, host, unitId);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ unknown: true });
  });

  it('endereço que o Nominatim não acha: unknown', async () => {
    const { host, unitId } = await store([{ name: 'Centro', area: AROUND }]);
    const app = newApp(fakeFetch({ body: [] }).fetch);

    expect(await (await ask(app, host, unitId)).json()).toEqual({ unknown: true });
  });

  it('cota global de 1 consulta por segundo estourada: unknown', async () => {
    const { host, unitId } = await store([{ name: 'Centro', area: AROUND }]);
    const f = fakeFetch(FOUND);
    const app = newApp(f.fetch);

    expect(await (await ask(app, host, unitId, { number: '1' })).json()).toHaveProperty('match');
    const second = await ask(app, host, unitId, { number: '2' });
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ unknown: true });
    expect(f.calls).toHaveLength(1);
  });

  it('o mesmo endereço sai do cache, sem nova consulta', async () => {
    const { host, unitId } = await store([{ name: 'Centro', area: AROUND }]);
    const f = fakeFetch(FOUND);
    const app = newApp(f.fetch);

    await ask(app, host, unitId, { number: '77' });
    app.clock.current = new Date(app.clock.current.getTime() + 5_000);
    const again = await ask(app, host, unitId, { number: '77' });

    expect(await again.json()).toHaveProperty('match');
    expect(f.calls).toHaveLength(1);
  });

  it('bairro inativo é ignorado', async () => {
    const { host, unitId } = await store([{ name: 'Centro', area: AROUND, active: false }]);
    const f = fakeFetch(FOUND);
    const app = newApp(f.fetch);

    expect(await (await ask(app, host, unitId)).json()).toEqual({ unknown: true });
    expect(f.calls).toHaveLength(0);
  });

  it('unidade de outro tenant: 404', async () => {
    const mine = await store([{ name: 'Centro', area: AROUND }]);
    const other = await store([{ name: 'Centro', area: AROUND }]);
    const app = newApp(fakeFetch(FOUND).fetch);

    const res = await ask(app, mine.host, other.unitId);

    expect(res.status).toBe(404);
  });

  it('limite por IP: a 61ª chamada em 1 hora dá 429', async () => {
    const { host, unitId } = await store([{ name: 'Sem contorno', area: null }]);
    const app = newApp(fakeFetch(FOUND).fetch);
    const ip = randomIp();

    for (let i = 0; i < 60; i++) expect((await ask(app, host, unitId, { ip })).status).toBe(200);
    const blocked = await ask(app, host, unitId, { ip });

    expect(blocked.status).toBe(429);
    expect(await errorCode(blocked)).toBe('too_many_attempts');
  });

  it('faltando campo: 400', async () => {
    const { host, unitId } = await store([]);
    const app = newApp(fakeFetch(FOUND).fetch);

    const res = await app.request(
      `/public/stores/by-host/${host}/delivery-area?unitId=${unitId}&street=Rua`,
      { ip: randomIp() },
    );

    expect(res.status).toBe(400);
  });
});
