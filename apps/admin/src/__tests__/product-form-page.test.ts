// @vitest-environment happy-dom
// Cadastro de produto (spec 015), agora num modal sobre Produtos (spec 017): o essencial primeiro,
// as seções, criar e a foto ao criar.
import { createPinia, setActivePinia, type Pinia } from 'pinia';
import { QLayout, QPageContainer, Quasar } from 'quasar';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, type App } from 'vue';
import { RouterView, createMemoryHistory, createRouter, type Router } from 'vue-router';
import ProductFormPage from '../modules/menu/pages/ProductFormPage.vue';
import ProductsPage from '../modules/menu/pages/ProductsPage.vue';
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
  localStorage.clear();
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
      { path: '/cardapio/produtos', component: ProductsPage },
      {
        path: '/cardapio/produtos/novo',
        redirect: (to) => ({ path: '/cardapio/produtos', query: { ...to.query, novo: '1' } }),
      },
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

/** O campo pelo rótulo do Quasar (label for → input). */
function field(_root: HTMLElement, label: string): HTMLInputElement {
  // O modal fica fora da raiz (portal): procura no documento.
  const element = [...document.querySelectorAll<HTMLElement>('.q-field__label')].find(
    (candidate) => candidate.textContent?.trim() === label,
  )!;
  return document.getElementById(
    element.closest<HTMLLabelElement>('label.q-field')!.htmlFor,
  ) as HTMLInputElement;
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

const NEW = `/cardapio/produtos?novo=1&categoria=${BEBIDAS}`;

describe('cadastro de produto (spec 015, 017)', () => {
  it('uma bebida se cria com nome e preço, sem abrir seção, e o modal fecha com o aviso', async () => {
    const root = await open(NEW);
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
    expect(router.currentRoute.value.query.novo).toBeUndefined();
    expect(document.querySelector('.npd')).toBeNull();
    expect(document.body.textContent).toContain('Produto criado.');
  });

  it('criar e cadastrar outro: fica na tela, limpa o nome e mantém a categoria', async () => {
    const root = await open(NEW);
    await type(root, 'Nome', 'Coca');
    await type(root, 'Preço', '6');
    await click('Criar e cadastrar outro');

    expect(router.currentRoute.value.query.novo).toBe('1');
    expect(field(root, 'Nome').value).toBe('');
    expect(field(root, 'Preço').value).toBe('');
    expect(document.body.textContent).toContain('Coca criado. Cadastre o próximo.');
    await type(root, 'Nome', 'Guaraná');
    await type(root, 'Preço', '5');
    await click('Criar produto');
    expect(api.createMenuProduct).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoryId: BEBIDAS, name: 'Guaraná' }),
    );
  });

  it('a descrição com erro abre "Descrição e ingredientes" ao salvar', async () => {
    const root = await open(NEW);
    const section = [...document.querySelectorAll<HTMLButtonElement>('.ps__head')].find((b) =>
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
    await open('/cardapio/produtos?novo=1');
    expect(buttons('Voltar aos produtos')).toHaveLength(0);
  });

  it('a foto escolhida ao criar sobe depois do produto', async () => {
    vi.mocked(uploadImage).mockResolvedValue('tmp/chave');
    api.putMenuProductPhoto.mockResolvedValue(undefined);
    const root = await open(NEW);
    const input = document.querySelector<HTMLInputElement>('.pp input[type="file"]')!;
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
    expect(router.currentRoute.value.query.novo).toBeUndefined();
  });

  it('se a foto falha, o produto fica criado e a tela abre a edição', async () => {
    vi.mocked(uploadImage).mockRejectedValue(new Error('sem rede'));
    const root = await open(NEW);
    const input = document.querySelector<HTMLInputElement>('.pp input[type="file"]')!;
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

describe('edição de produto (spec 017: continua página)', () => {
  it('mudar o nome e sair pergunta "Sair sem salvar?"; responder sai', async () => {
    api.getStaffMenu.mockResolvedValue(
      staffMenu({ products: [product(1, { categoryId: BEBIDAS, name: 'Coca' })] }),
    );
    const root = await open(`/cardapio/produtos/${id(1)}`);
    await type(root, 'Nome', 'Coca Zero');

    // A navegação fica pendente até a resposta do diálogo.
    void router.push('/cardapio/produtos');
    await settle();
    expect(document.body.textContent).toContain('Sair sem salvar?');
    expect(router.currentRoute.value.path).toBe(`/cardapio/produtos/${id(1)}`);

    await click('Sair sem salvar');
    expect(router.currentRoute.value.path).toBe('/cardapio/produtos');
  });
});
