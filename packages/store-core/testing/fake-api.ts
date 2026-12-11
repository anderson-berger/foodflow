// O fetch falso dos testes da loja e do store-core. Só o fetch é falso: o api-client é o de verdade.
import { expect, onTestFinished, vi } from 'vitest';

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
export const apiError = (status: number, code: string) =>
  json({ error: { code, message: code }, requestId: 'req-1' }, status);

export type FakeRoutes = Record<string, () => Response | Promise<Response>>;

/**
 * Instala um fetch falso que responde pela URL: a chave é o fim do caminho. Uma URL sem
 * rota reprova o teste no fim dele, porque a loja trataria a recusa como falha de rede.
 * Chame dentro do teste ou de um beforeEach.
 */
export function fakeApi(fakeRoutes: FakeRoutes) {
  const unknown: string[] = [];
  // O init entra no tipo para o teste poder conferir o método e o corpo das chamadas.
  const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>((url) => {
    const match = Object.entries(fakeRoutes).find(([end]) => url.endsWith(end));
    if (match) return Promise.resolve(match[1]());
    // O storefront também busca os produtos. Os testes que não os conhecem (a maioria, que
    // vem da 003) continuam valendo com um catálogo vazio, em vez de reprovar.
    if (url.endsWith('/products/catalog')) {
      return Promise.resolve(json({ categories: [], optionGroups: [] }));
    }
    // O cardápio novo (spec 013) também é buscado, e a loja segue sem ele: o mesmo vale aqui.
    if (url.endsWith('/menu')) {
      return Promise.resolve(json({ grids: [], categories: [], optionGroups: [] }));
    }
    unknown.push(url);
    return Promise.reject(new Error(`fakeApi: sem rota para ${url}`));
  });
  vi.stubGlobal('fetch', fetch);
  onTestFinished(() => {
    expect(unknown).toEqual([]);
  });
  return fetch;
}
