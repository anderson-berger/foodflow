// Regras comuns a todas as chamadas.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient } from '../src/index.js';
import { apiError, clientReturning, json, noContent } from './fake-fetch.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('escrita sem dados', () => {
  it('openUnit manda Content-Type: application/json e corpo {}', async () => {
    const { api, calls } = clientReturning(() => apiError(404, 'not_found'));

    await api.openUnit('1').catch(() => undefined);

    expect(calls[0]!.init.headers).toEqual({ 'content-type': 'application/json' });
    expect(calls[0]!.init.body).toBe('{}');
  });
});

describe('parâmetros no caminho', () => {
  it('são codificados e não mudam a rota chamada', async () => {
    const { api, calls } = clientReturning(() => apiError(400, 'validation_failed'));

    await api.getStoreByHost('forno-alto.loja.localhost:9002').catch(() => undefined);
    await api.openUnit('a/b?c=1').catch(() => undefined);

    expect(calls.map((call) => call.url)).toEqual([
      '/api/public/stores/by-host/forno-alto.loja.localhost%3A9002',
      '/api/staff/units/a%2Fb%3Fc%3D1/open',
    ]);
  });
});

describe('resposta fora do contrato', () => {
  it.each<[string, () => Response, number]>([
    ['campo com tipo errado', () => json({ storeName: 1, units: [] }), 200],
    ['sucesso que não é JSON', () => new Response('<html>', { status: 200 }), 200],
    ['204 onde se esperava um corpo', noContent, 204],
  ])('%s → invalid_response, com o erro do Zod no console', async (_name, response, status) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { api } = clientReturning(response);

    await expect(api.getStoreByHost('x.loja.localhost')).rejects.toMatchObject({
      status,
      code: 'invalid_response',
    });
    expect(log).toHaveBeenCalledWith(
      'Resposta fora do contrato: GET /api/public/stores/by-host/x.loja.localhost',
      expect.objectContaining({ name: 'ZodError' }),
    );
  });

  it('corpo onde se esperava 204 também é recusado', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { api } = clientReturning(() => json({ ok: true }));

    await expect(api.logout()).rejects.toMatchObject({ code: 'invalid_response' });
  });

  it('204 não tenta ler JSON', async () => {
    const response = noContent();
    const read = vi.spyOn(response, 'json');
    const { api } = clientReturning(() => response);

    await expect(api.logout()).resolves.toBeUndefined();
    expect(read).not.toHaveBeenCalled();
  });
});

describe('erro fora do formato da seção 9', () => {
  it.each<[string, () => Response, number]>([
    ['HTML de um 502', () => new Response('<h1>Bad Gateway</h1>', { status: 502 }), 502],
    ['sem corpo', () => new Response(null, { status: 503 }), 503],
    ['JSON de outro formato', () => json({ message: 'Forbidden' }, 403), 403],
    ['código desconhecido', () => apiError(418, 'teapot'), 418],
  ])('%s → internal_error com o status real', async (_name, response, status) => {
    const { api } = clientReturning(response);

    const error: unknown = await api.me().catch((err: unknown) => err);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status, code: 'internal_error', message: 'Erro interno' });
    expect((error as ApiError).requestId).toBeUndefined();
  });
});

describe('fetch', () => {
  it('sem um fetch injetado, usa o global sem amarrá-lo a outro objeto', async () => {
    let calledOnGlobal = false;
    vi.stubGlobal('fetch', function (this: unknown) {
      calledOnGlobal = this === globalThis;
      return Promise.resolve(noContent());
    });

    await createApiClient().logout();

    // No navegador, qualquer `this` diferente do window dá "Illegal invocation".
    expect(calledOnGlobal).toBe(true);
  });

  it('falha de rede sai como o erro do próprio fetch', async () => {
    const api = createApiClient({ fetch: () => Promise.reject(new TypeError('sem rede')) });

    await expect(api.me()).rejects.toThrow(TypeError);
  });
});
