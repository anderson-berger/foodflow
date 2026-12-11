// @vitest-environment happy-dom
// Cadastro de produto (spec 015): o essencial primeiro, as seções, criar e a foto ao criar.
import { createPinia, setActivePinia, type Pinia } from 'pinia';
import { QLayout, QPageContainer, Quasar } from 'quasar';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, type App } from 'vue';
import { RouterView, createMemoryHistory, createRouter, type Router } from 'vue-router';
import ProductFormPage from '../modules/menu/pages/ProductFormPage.vue';
import { useSessionStore } from '../stores/session';
import { api } from './api-mock';
import { meAs } from './fixtures';
import { id, product, staffMenu } from './menu-fixtures';

vi.mock('../boot/api', () => import('./api-mock'));
vi.mock('../images/prepare-image', () => ({
  prepareImage: vi.fn(() => Promise.resolve(new Blob(['x'], { type: 'image/webp' }))),
}));
vi.mock('../images/upload', () => ({ uploadImage: vi.fn() }));

const { uploadImage } = await import('../images/upload');
const BEBIDAS = id(23);

let app: App | undefined;
let router: Router;
let pinia: Pinia;

beforeEach(async () => {
  vi.mocked(uploadImage).mockReset();
  for (const mock of Object.values(api)) mock.mockReset();
  pinia = createPinia();
  setActivePinia(pinia);
  api.me.mockResolvedValue(meAs('owner'));
  await useSessionStore().load();
  api.getStaffMenu.mockResolvedValue(staffMenu());
  api.createMenuProduct.mockResolvedValue(product(9, { categoryId: BEBIDAS, name: 'Coca' }));
  URL.createObjectURL = vi.fn(() => 'blob:foto');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
  app = undefined;
});

const settle = async () => {
  for (let i = 0; i < 8; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
  }
};

async function open(url: string) {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/cardapio/produtos', component: { template: '<div>lista</div>' } },
      { path: '/cardapio/produtos/novo', component: ProductFormPage },
      { path: '/cardapio/produtos/:id', component: ProductFormPage },
    ],
  });
  await router.push(url);
  const root = document.body.appendChild(document.createElement('div'));
  // O PageShell é um q-page: precisa do layout em volta.
  app = createApp({
    render: () => h(QLayout, null, () => h(QPageContainer, null, () => h(RouterView))),
  })
    .use(Quasar)
    .use(pinia)
    .use(router);
  app.mount(root);
  await settle();
  return root;
}

/** O campo pelo rótulo do FfField (label for → input). */
function field(root: HTMLElement, label: string): HTMLInputElement {
  const element = [...root.querySelectorAll<HTMLLabelElement>('label.ff-field__label')].find(
    (candidate) => candidate.textContent?.trim() === label,
  )!;
  return document.getElementById(element.htmlFor) as HTMLInputElement;
}

async function type(root: HTMLElement, label: string, value: string) {
  const input = field(root, label);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await nextTick();
}

const buttons = (text: string) =>
  [...document.querySelectorAll('button')].filter((b) => b.textContent?.trim() === text);

async function click(text: string) {
  buttons(text)[0]!.click();
  await settle();
}

describe('cadastro de produto (spec 015)', () => {
  it('uma bebida se cria com nome e preço, sem abrir seção, e volta para a lista', async () => {
    const root = await open(`/cardapio/produtos/novo?categoria=${BEBIDAS}`);
    await type(root, 'Nome', 'Coca');
    await type(root, 'Preço', '6');
    await click('Criar produto');

    expect(api.createMenuProduct).toHaveBeenCalledWith(
      expect.objectContaining({
        categoryId: BEBIDAS,
        name: 'Coca',
        variants: [{ name: 'Único', priceCents: 600 }],
      }),
    );
    expect(router.currentRoute.value.path).toBe('/cardapio/produtos');
  });

  it('criar e cadastrar outro: fica na tela, limpa o nome e mantém a categoria', async () => {
    const root = await open(`/cardapio/produtos/novo?categoria=${BEBIDAS}`);
    await type(root, 'Nome', 'Coca');
    await type(root, 'Preço', '6');
    await click('Criar e cadastrar outro');

    expect(router.currentRoute.value.path).toBe('/cardapio/produtos/novo');
    expect(field(root, 'Nome').value).toBe('');
    expect(field(root, 'Preço').value).toBe('');
    expect(root.textContent).toContain('Coca criado. Cadastre o próximo.');
    await type(root, 'Nome', 'Guaraná');
    await type(root, 'Preço', '5');
    await click('Criar produto');
    expect(api.createMenuProduct).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoryId: BEBIDAS, name: 'Guaraná' }),
    );
  });

  it('a descrição com erro abre "Descrição e ingredientes" ao salvar', async () => {
    const root = await open(`/cardapio/produtos/novo?categoria=${BEBIDAS}`);
    const section = [...root.querySelectorAll<HTMLButtonElement>('.ps__head')].find((b) =>
      b.textContent?.includes('Descrição e ingredientes'),
    )!;
    expect(section.getAttribute('aria-expanded')).toBe('false');
    await type(root, 'Nome', 'Coca');
    await type(root, 'Preço', '6');
    await type(root, 'Descrição', 'x'.repeat(301));
    await click('Criar produto');

    expect(api.createMenuProduct).not.toHaveBeenCalled();
    expect(section.getAttribute('aria-expanded')).toBe('true');
  });

  it('não tem "Voltar aos produtos"', async () => {
    await open('/cardapio/produtos/novo');
    expect(buttons('Voltar aos produtos')).toHaveLength(0);
  });

  it('a foto escolhida ao criar sobe depois do produto', async () => {
    vi.mocked(uploadImage).mockResolvedValue('tmp/chave');
    api.putMenuProductPhoto.mockResolvedValue(undefined);
    const root = await open(`/cardapio/produtos/novo?categoria=${BEBIDAS}`);
    const input = root.querySelector<HTMLInputElement>('.pp input[type="file"]')!;
    Object.defineProperty(input, 'files', {
      value: [new File(['x'], 'coca.jpg', { type: 'image/jpeg' })],
    });
    input.dispatchEvent(new Event('change'));
    await settle();
    expect(uploadImage).not.toHaveBeenCalled();

    await type(root, 'Nome', 'Coca');
    await type(root, 'Preço', '6');
    await click('Criar produto');

    expect(uploadImage).toHaveBeenCalledTimes(1);
    expect(api.putMenuProductPhoto).toHaveBeenCalledWith(id(9), { key: 'tmp/chave' });
    expect(router.currentRoute.value.path).toBe('/cardapio/produtos');
  });

  it('se a foto falha, o produto fica criado e a tela abre a edição', async () => {
    vi.mocked(uploadImage).mockRejectedValue(new Error('sem rede'));
    const root = await open(`/cardapio/produtos/novo?categoria=${BEBIDAS}`);
    const input = root.querySelector<HTMLInputElement>('.pp input[type="file"]')!;
    Object.defineProperty(input, 'files', {
      value: [new File(['x'], 'coca.jpg', { type: 'image/jpeg' })],
    });
    input.dispatchEvent(new Event('change'));
    await settle();
    await type(root, 'Nome', 'Coca');
    await type(root, 'Preço', '6');
    await click('Criar produto');

    expect(api.createMenuProduct).toHaveBeenCalledTimes(1);
    expect(router.currentRoute.value.path).toBe(`/cardapio/produtos/${id(9)}`);
  });
});
