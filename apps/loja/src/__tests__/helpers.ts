// Apoio dos testes da loja. Só o fetch é falso: o api-client é o de verdade.
import { createPinia } from 'pinia';
import { Quasar } from 'quasar';
import { createApp, nextTick, type App, type Component } from 'vue';
import { createMemoryHistory, createRouter, type Router } from 'vue-router';
import { expect, onTestFinished, vi } from 'vitest';
import { routes } from '../router/routes';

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
    unknown.push(url);
    return Promise.reject(new Error(`fakeApi: sem rota para ${url}`));
  });
  vi.stubGlobal('fetch', fetch);
  onTestFinished(() => {
    expect(unknown).toEqual([]);
  });
  return fetch;
}

/** Espera as promessas pendentes (o fetch e a leitura do corpo) e a tela ser redesenhada. */
export async function settle() {
  await new Promise((resolve) => setTimeout(resolve));
  await nextTick();
}

/** Monta uma página com o Quasar, um Pinia novo e as rotas da loja. Quem chama desmonta. */
export async function mountPage(
  component: Component,
  { path = '/' }: { path?: string } = {},
): Promise<{ app: App; router: Router }> {
  const router = createRouter({ history: createMemoryHistory(), routes });
  const root = document.body.appendChild(document.createElement('div'));
  const app = createApp(component).use(Quasar).use(createPinia()).use(router);
  await router.push(path);
  await router.isReady();
  app.mount(root);
  await settle();
  return { app, router };
}

export const all = (selector: string, root: ParentNode = document.body) => [
  ...root.querySelectorAll<HTMLElement>(selector),
];

/** O único elemento do seletor; falha se houver nenhum ou mais de um. */
export function get(selector: string, root?: ParentNode): HTMLElement {
  const found = all(selector, root);
  expect({ selector, found: found.length }).toEqual({ selector, found: 1 });
  return found[0]!;
}

export const text = (element: Element = document.body) =>
  element.textContent.replace(/\s+/g, ' ').trim();
