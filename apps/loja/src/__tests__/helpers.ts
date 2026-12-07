// Apoio dos testes da loja. Só o fetch é falso: o api-client é o de verdade.
import { createPinia } from 'pinia';
import { Quasar, Screen } from 'quasar';
import { createApp, h, nextTick, type App, type Component } from 'vue';
import { createMemoryHistory, createRouter, type Router } from 'vue-router';
import { expect } from 'vitest';
import { routes } from '../router/routes';

export { apiError, fakeApi, json, type FakeRoutes } from '@foodflow/store-core/testing';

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

/**
 * Força o corte de largura do Balcão (1024 px). A primeira instalação do Quasar relê a janela
 * e desfaz o valor posto antes dela: por isso instala primeiro, numa app descartável.
 */
export function setMobile(mobile: boolean) {
  createApp({}).use(Quasar);
  Screen.lt.md = mobile;
}

/** Monta um componente de `ui/` com o Quasar e nada mais. Quem chama desmonta. */
export async function mountUi(
  component: Component,
  props: Record<string, unknown> = {},
  slots: Record<string, string> = {},
): Promise<{ app: App; root: HTMLElement }> {
  const root = document.body.appendChild(document.createElement('div'));
  const app = createApp({
    render: () =>
      h(component, props, Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, () => v]))),
  }).use(Quasar);
  app.mount(root);
  await settle();
  return { app, root };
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
