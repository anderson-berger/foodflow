// CEP e localização (spec 023). Nenhum teste chama a rede: o fetch é falso.
import { describe, expect, it, vi } from 'vitest';
import {
  authApp,
  createMember,
  errorCode,
  randomIp,
} from '../../../platform/auth/__tests__/helpers.js';
import { GEO_LIMITS } from '../index.js';

// Cada login roda o scrypt de verdade, que é lento de propósito.
vi.setConfig({ testTimeout: 30_000 });

type Reply = { status?: number; body?: unknown } | Error;

/** Um fetch que responde por parte da URL e guarda as chamadas. */
function fakeFetch(replies: Record<string, Reply>) {
  const calls: string[] = [];
  const fn = vi.fn((input: string) => {
    const url = input;
    calls.push(url);
    const key = Object.keys(replies).find((k) => url.includes(k));
    const reply = key === undefined ? new Error('sem resposta') : replies[key]!;
    if (reply instanceof Error) return Promise.reject(reply);
    return Promise.resolve(
      new Response(JSON.stringify(reply.body ?? {}), { status: reply.status ?? 200 }),
    );
  });
  return { fetch: fn as unknown as typeof fetch, calls };
}

const BRASIL = {
  cep: '01310100',
  state: 'SP',
  city: 'São Paulo',
  neighborhood: 'Bela Vista',
  street: 'Avenida Paulista',
  location: { type: 'Point', coordinates: { longitude: '-46.655881', latitude: '-23.561414' } },
};
const VIA = {
  cep: '01310-100',
  logradouro: 'Avenida Paulista',
  bairro: 'Bela Vista',
  localidade: 'São Paulo',
  uf: 'SP',
  ibge: '3550308',
};

const getCep = (app: ReturnType<typeof authApp>, cep: string, ip = randomIp()) =>
  app.request(`/public/cep/${cep}`, { ip });

describe('GET /public/cep/:cep', () => {
  it('BrasilAPI responde: devolve rua, bairro, cidade, UF e o ponto', async () => {
    const f = fakeFetch({ 'brasilapi.com.br': { body: BRASIL } });
    const app = authApp({ fetch: f.fetch });

    const res = await getCep(app, '01310-100');

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      postalCode: '01310100',
      street: 'Avenida Paulista',
      district: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
      cityIbgeCode: null,
      location: { lat: -23.561414, lng: -46.655881 },
    });
    expect(f.calls[0]).toContain('/cep/v2/01310100');
  });

  it('coordenada vazia ou zerada no BrasilAPI vira location nulo, não o ponto (0, 0)', async () => {
    for (const [cep, coordinates] of [
      ['30130011', { latitude: '', longitude: '' }],
      ['30130012', {}],
      ['30130013', { latitude: '0', longitude: '0' }],
    ] as const) {
      const f = fakeFetch({
        'brasilapi.com.br': { body: { ...BRASIL, cep, location: { type: 'Point', coordinates } } },
      });
      const res = await getCep(authApp({ fetch: f.fetch }), cep);

      expect(res.status).toBe(200);
      expect(((await res.json()) as { location: unknown }).location).toBeNull();
    }
  });

  it('o segundo pedido do mesmo CEP vem do cache e não chama o serviço', async () => {
    const f = fakeFetch({ 'brasilapi.com.br': { body: { ...BRASIL, cep: '20040020' } } });
    const app = authApp({ fetch: f.fetch });

    expect((await getCep(app, '20040020')).status).toBe(200);
    const again = await getCep(app, '20040-020');

    expect(again.status).toBe(200);
    expect(f.calls).toHaveLength(1);
  });

  it('BrasilAPI cai e o ViaCEP responde (sem ponto, com IBGE)', async () => {
    const f = fakeFetch({
      'brasilapi.com.br': { status: 500 },
      'viacep.com.br': { body: VIA },
    });
    const app = authApp({ fetch: f.fetch });

    const res = await getCep(app, '30140071');

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      street: 'Avenida Paulista',
      cityIbgeCode: '3550308',
      location: null,
    });
    expect(f.calls).toHaveLength(2);
  });

  it('CEP de cidade inteira: rua e bairro vêm nulos', async () => {
    const f = fakeFetch({
      'brasilapi.com.br': { body: { cep: '69900000', state: 'AC', city: 'Rio Branco' } },
    });
    const res = await getCep(authApp({ fetch: f.fetch }), '69900000');
    expect(await res.json()).toMatchObject({ street: null, district: null, city: 'Rio Branco' });
  });

  it('os dois serviços caem: 503 cep_unavailable, sem guardar nada', async () => {
    const f = fakeFetch({
      'brasilapi.com.br': new Error('timeout'),
      'viacep.com.br': { status: 502 },
    });
    const app = authApp({ fetch: f.fetch });

    const res = await getCep(app, '40020000');

    expect(res.status).toBe(503);
    expect(await errorCode(res)).toBe('cep_unavailable');
  });

  it('CEP inexistente: 404 cep_not_found', async () => {
    const f = fakeFetch({
      'brasilapi.com.br': { status: 404 },
      'viacep.com.br': { body: { erro: 'true' } },
    });

    const res = await getCep(authApp({ fetch: f.fetch }), '00000000');

    expect(res.status).toBe(404);
    expect(await errorCode(res)).toBe('cep_not_found');
  });

  it('CEP malformado: 400, sem chamar ninguém', async () => {
    const f = fakeFetch({});
    const res = await getCep(authApp({ fetch: f.fetch }), '123');
    expect(res.status).toBe(400);
    expect(f.calls).toHaveLength(0);
  });

  it('passou do limite por IP: 429 too_many_attempts, mesmo com o CEP no cache', async () => {
    const f = fakeFetch({ 'brasilapi.com.br': { body: { ...BRASIL, cep: '88010000' } } });
    const app = authApp({ fetch: f.fetch });
    const ip = randomIp();

    for (let i = 0; i < GEO_LIMITS.cepIp.limit; i++) {
      expect((await getCep(app, '88010000', ip)).status).toBe(200);
    }
    const blocked = await getCep(app, '88010000', ip);

    expect(blocked.status).toBe(429);
    expect(await errorCode(blocked)).toBe('too_many_attempts');
    // Outro IP não é afetado.
    expect((await getCep(app, '88010000')).status).toBe(200);
  });
});

describe('GET /staff/geo/locate', () => {
  const QUERY = '?street=Avenida%20Paulista&number=1000&city=S%C3%A3o%20Paulo&state=SP';
  const NOMINATIM = { 'nominatim.openstreetmap.org': { body: [{ lat: '-23.56', lon: '-46.65' }] } };

  // O relógio de cada teste anda alguns segundos: a cota de 1 consulta por segundo é do sistema todo.
  async function signedIn(fetch: typeof globalThis.fetch, role: 'owner' | 'kitchen' = 'owner') {
    const app = authApp({ fetch });
    const { account } = await createMember(role);
    return { app, cookie: await app.signIn(account.email) };
  }

  it('sem sessão: 401', async () => {
    const f = fakeFetch(NOMINATIM);
    const app = authApp({ fetch: f.fetch });
    const res = await app.request(`/staff/geo/locate${QUERY}`);
    expect(res.status).toBe(401);
    expect(f.calls).toHaveLength(0);
  });

  it('papel sem units.update: 403', async () => {
    const f = fakeFetch(NOMINATIM);
    const { app, cookie } = await signedIn(f.fetch, 'kitchen');
    const res = await app.request(`/staff/geo/locate${QUERY}`, { cookie });
    expect(res.status).toBe(403);
    expect(f.calls).toHaveLength(0);
  });

  it('acha o ponto, guarda e a segunda consulta vem do cache', async () => {
    const f = fakeFetch(NOMINATIM);
    const { app, cookie } = await signedIn(f.fetch);

    const first = await app.request(`/staff/geo/locate${QUERY}`, { cookie });
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ location: { lat: -23.56, lng: -46.65 } });
    expect(f.calls[0]).toContain('countrycodes=br');

    const again = await app.request(`/staff/geo/locate${QUERY}`, { cookie });
    expect(await again.json()).toEqual({ location: { lat: -23.56, lng: -46.65 } });
    expect(f.calls).toHaveLength(1);
  });

  it('sem resultado: location nulo', async () => {
    const f = fakeFetch({ 'nominatim.openstreetmap.org': { body: [] } });
    const { app, cookie } = await signedIn(f.fetch);
    app.clock.current = new Date('2026-01-01T12:00:10Z');
    const res = await app.request(
      `/staff/geo/locate?street=Rua%20Nada&number=1&city=Lugar&state=AC`,
      {
        cookie,
      },
    );
    expect(await res.json()).toEqual({ location: null });
  });

  it('serviço fora: 503 geocode_unavailable', async () => {
    const f = fakeFetch({ 'nominatim.openstreetmap.org': new Error('fora') });
    const { app, cookie } = await signedIn(f.fetch);
    app.clock.current = new Date('2026-01-01T12:00:20Z');
    const res = await app.request(`/staff/geo/locate?street=Rua%20B&number=2&city=Lugar&state=AC`, {
      cookie,
    });
    expect(res.status).toBe(503);
    expect(await errorCode(res)).toBe('geocode_unavailable');
  });

  it('no máximo 1 consulta ao Nominatim por segundo: a segunda no mesmo instante dá 429', async () => {
    const f = fakeFetch({ 'nominatim.openstreetmap.org': { body: [{ lat: '-1', lon: '-2' }] } });
    const { app, cookie } = await signedIn(f.fetch);
    app.clock.current = new Date('2026-01-01T12:00:30Z');
    const ask = (n: number) =>
      app.request(`/staff/geo/locate?street=Rua%20C&number=${n}&city=Lugar&state=AC`, { cookie });

    expect((await ask(1)).status).toBe(200);
    const blocked = await ask(2);
    expect(blocked.status).toBe(429);
    expect(await errorCode(blocked)).toBe('too_many_attempts');

    app.clock.current = new Date('2026-01-01T12:00:32Z');
    expect((await ask(2)).status).toBe(200);
  });

  it('faltando campo: 400', async () => {
    const f = fakeFetch(NOMINATIM);
    const { app, cookie } = await signedIn(f.fetch);
    const res = await app.request('/staff/geo/locate?street=Rua%20A', { cookie });
    expect(res.status).toBe(400);
  });
});

describe('GET /staff/geo/cities (spec 032)', () => {
  const IBGE = {
    '/estados/AC/municipios': {
      body: [
        { id: 1200401, nome: 'Rio Branco' },
        { id: 1200013, nome: 'Acrelândia' },
      ],
    },
  };

  async function signedIn(fetch: typeof globalThis.fetch, role: 'owner' | 'kitchen' = 'owner') {
    const app = authApp({ fetch });
    const { account } = await createMember(role);
    return { app, cookie: await app.signIn(account.email) };
  }

  it('lista os municípios da UF em ordem alfabética e a segunda consulta vem do cache', async () => {
    const f = fakeFetch(IBGE);
    const { app, cookie } = await signedIn(f.fetch);
    const first = await app.request('/staff/geo/cities?state=AC', { cookie });
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({
      items: [
        { code: '1200013', name: 'Acrelândia', state: 'AC' },
        { code: '1200401', name: 'Rio Branco', state: 'AC' },
      ],
    });
    const second = await app.request('/staff/geo/cities?state=AC', { cookie });
    expect(second.status).toBe(200);
    expect(f.calls).toHaveLength(1);
  });

  it('UF inválida: 400; papel sem units.update: 403; IBGE fora: 503', async () => {
    const f = fakeFetch(IBGE);
    const { app, cookie } = await signedIn(f.fetch);
    expect((await app.request('/staff/geo/cities?state=acre', { cookie })).status).toBe(400);
    expect((await app.request('/staff/geo/cities', { cookie })).status).toBe(400);

    const kitchen = await signedIn(f.fetch, 'kitchen');
    expect(
      (await kitchen.app.request('/staff/geo/cities?state=AC', { cookie: kitchen.cookie })).status,
    ).toBe(403);

    const down = await signedIn(fakeFetch({}).fetch);
    const res = await down.app.request('/staff/geo/cities?state=RR', { cookie: down.cookie });
    expect(res.status).toBe(503);
  });
});
