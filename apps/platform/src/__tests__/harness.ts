// Monta uma página real do Quasar num DOM falso, com router em memória.
import { Quasar, QLayout, QPageContainer } from 'quasar';
import { createPinia } from 'pinia';
import { createApp, h, nextTick, type App, type Component } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';

let mounted: App | undefined;

export const settle = async () => {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
  }
};

export async function open(
  page: Component,
  path: string,
  routePattern = path,
  extra: { path: string }[] = [],
) {
  // As páginas internas pedem um QLayout em volta, como o MainLayout faz; a de login traz o seu.
  const layout = {
    render: () => h(QLayout, null, () => h(QPageContainer, null, () => h(RouterView))),
  };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      page.name === 'LoginPage' || path.startsWith('/login')
        ? { path: routePattern, component: page }
        : {
            path: '/',
            component: layout,
            children: [{ path: routePattern.slice(1), component: page }],
          },
      ...extra.map((route) => ({ ...route, component: { template: '<div>outra</div>' } })),
    ],
  });
  await router.push(path);
  const root = document.body.appendChild(document.createElement('div'));
  mounted = createApp({ template: '<router-view />' }).use(Quasar).use(createPinia()).use(router);
  mounted.mount(root);
  await settle();
  return { root, router };
}

export function unmount() {
  mounted?.unmount();
  document.body.innerHTML = '';
  mounted = undefined;
}

const inputOf = (root: ParentNode, label: string) =>
  [...root.querySelectorAll('label')]
    .find((l) => l.textContent?.includes(label))!
    .querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea')!;

export async function type(root: ParentNode, label: string, value: string) {
  const input = inputOf(root, label);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await nextTick();
}

export const valueOf = (root: ParentNode, label: string) => inputOf(root, label).value;

export async function click(el: Element | null) {
  (el as HTMLElement).click();
  await settle();
}

export const byText = (root: ParentNode, selector: string, text: string) =>
  [...root.querySelectorAll(selector)].find((el) => el.textContent?.includes(text)) ?? null;

export const hasText = (root: ParentNode, text: string) => (root.textContent ?? '').includes(text);
