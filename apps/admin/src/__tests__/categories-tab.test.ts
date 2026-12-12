// @vitest-environment happy-dom
// O "Nova categoria" do CategoriesTab: com texto no desktop, só o "+" no celular (spec 018).
import { Quasar } from 'quasar';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue';
import CategoriesTab from '../modules/menu/tabs/CategoriesTab.vue';
import type { MenuConfigState } from '../modules/menu/useMenuConfig';
import { staffMenu } from './menu-fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

let app: App | undefined;
afterEach(async () => {
  app?.unmount();
  document.body.innerHTML = '';
  app = undefined;
  await resize(1024);
});

/** O Screen do Quasar só lê a largura nova no evento resize. */
async function resize(width: number) {
  const dom = (window as unknown as { happyDOM?: { setInnerWidth(width: number): void } }).happyDOM;
  dom?.setInnerWidth(width);
  window.dispatchEvent(new Event('resize'));
  await new Promise((done) => setTimeout(done, 50));
  await nextTick();
}

async function mountTab(): Promise<HTMLElement> {
  const state = {
    menu: ref(staffMenu()),
    saving: ref(false),
    error: ref(null),
    notice: ref(null),
    canManage: ref(true),
    save: vi.fn(),
  } as unknown as MenuConfigState;
  const root = document.body.appendChild(document.createElement('div'));
  app = createApp(defineComponent({ setup: () => () => h(CategoriesTab, { state }) })).use(Quasar);
  app.mount(root);
  await nextTick();
  return root;
}

const newButton = (root: HTMLElement) =>
  root.querySelector<HTMLElement>('button[aria-label="Nova categoria"]');

describe('CategoriesTab: Nova categoria', () => {
  it('no desktop, mostra o texto', async () => {
    const root = await mountTab();
    await resize(1024);

    expect(newButton(root)?.textContent).toContain('Nova categoria');
    expect(newButton(root)?.classList.contains('q-btn--round')).toBe(false);
  });

  it('no celular, só o ícone, com o rótulo no aria-label', async () => {
    const root = await mountTab();
    await resize(390);
    const button = newButton(root);

    expect(button).not.toBeNull();
    expect(button?.textContent).not.toContain('Nova categoria');
    expect(button?.classList.contains('q-btn--round')).toBe(true);
  });
});
