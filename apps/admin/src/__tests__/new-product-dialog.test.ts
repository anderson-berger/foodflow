// @vitest-environment happy-dom
// O modal "Novo produto" sobre Produtos (spec 017, decisão 192): URL, rascunho e permissão.
import { createPinia, setActivePinia, type Pinia } from 'pinia';
import { QLayout, QPageContainer, Quasar } from 'quasar';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, type App } from 'vue';
import { RouterView, createMemoryHistory, createRouter, type Router } from 'vue-router';
import { toProductForm } from '../modules/menu/product-form';
import { menuRoutes } from '../modules/menu/routes';
import { draftKey, readDraft, writeDraft } from '../modules/menu/product-draft';
import { useSessionStore } from '../stores/session';
import { api } from './api-mock';
import { meAs } from './fixtures';
import { id, product, staffMenu } from './menu-fixtures';

vi.mock('../boot/api', () => import('./api-mock'));
vi.mock('../images/prepare-image', () => ({ prepareImage: vi.fn() }));
vi.mock('../images/upload', () => ({ uploadImage: vi.fn() }));

const BEBIDAS = id(23);
let app: App | undefined;
let router: Router;
let pinia: Pinia;

beforeEach(async () => {
  localStorage.clear();
  for (const mock of Object.values(api)) mock.mockReset();
  pinia = createPinia();
  setActivePinia(pinia);
  api.me.mockResolvedValue(meAs('owner'));
  await useSessionStore().load();
  api.getStaffMenu.mockResolvedValue(
    staffMenu({ products: [product(1, { categoryId: BEBIDAS })] }),
  );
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

async function open(
  url: string,
  role: Parameters<typeof meAs>[0] = 'owner',
  accountId = 'account-1',
) {
  api.me.mockResolvedValue(
    meAs(role, { account: { id: accountId, email: 'a@x.test', name: 'Conta' } }),
  );
  await useSessionStore().load();
  router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/cardapio', children: menuRoutes }],
  });
  await router.push(url);
  const root = document.body.appendChild(document.createElement('div'));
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

/** O botão pelo texto ou, quando só tem o ícone (celular), pelo aria-label. */
const buttons = (text: string) =>
  [...document.querySelectorAll('button')].filter(
    (b) =>
      b.textContent?.trim().replace(/^add/, '') === text || b.getAttribute('aria-label') === text,
  );
const byLabel = (label: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
const modal = () => document.querySelector('.npd');

async function click(element: HTMLElement | undefined | null) {
  element!.click();
  await settle();
}

function field(label: string): HTMLInputElement {
  const element = [...document.querySelectorAll<HTMLElement>('.q-field__label')].find(
    (candidate) => candidate.textContent?.trim() === label,
  )!;
  return document.getElementById(
    element.closest<HTMLLabelElement>('label.q-field')!.htmlFor,
  ) as HTMLInputElement;
}

async function type(label: string, value: string) {
  const input = field(label);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await nextTick();
}

const key = (accountId = 'account-1') =>
  draftKey(useSessionStore().me?.activeTenant?.id, accountId);

describe('abrir o modal (spec 017)', () => {
  it('o botão do cabeçalho abre o modal com ?novo=1', async () => {
    await open('/cardapio/produtos');
    expect(modal()).toBeNull();
    await click(buttons('Novo produto')[0]);

    expect(router.currentRoute.value.query).toEqual({ novo: '1' });
    expect(router.currentRoute.value.path).toBe('/cardapio/produtos');
    expect(modal()).not.toBeNull();
    // O elemento com role="dialog" tem o nome "Novo produto".
    const dialog = document.querySelector('[role="dialog"]')!;
    const title = document.getElementById(dialog.getAttribute('aria-labelledby')!);
    expect(title?.textContent).toBe('Novo produto');
  });

  it('o link do fim da categoria leva a categoria e ela já vem escolhida', async () => {
    await open('/cardapio/produtos');
    const link = [...document.querySelectorAll<HTMLAnchorElement>('.products-card__empty a')].find(
      (a) => a.closest('.products-card')?.textContent?.includes('Combos'),
    )!;
    await click(link);

    expect(router.currentRoute.value.query).toEqual({ novo: '1', categoria: id(24) });
    expect(document.querySelector('.q-field__native')?.textContent).toBeDefined();
    expect(modal()!.textContent).toContain('Combos');
  });

  it('/cardapio/produtos/novo?categoria=X leva a ?novo=1&categoria=X, com o modal aberto', async () => {
    await open(`/cardapio/produtos/novo?categoria=${BEBIDAS}`);

    expect(router.currentRoute.value.fullPath).toBe(
      `/cardapio/produtos?categoria=${BEBIDAS}&novo=1`,
    );
    expect(modal()).not.toBeNull();
  });

  it('sem catalog.manage, ?novo=1 não abre o modal e sai da URL', async () => {
    await open('/cardapio/produtos?novo=1', 'attendant');

    expect(modal()).toBeNull();
    expect(router.currentRoute.value.query.novo).toBeUndefined();
  });

  it('o × fecha o modal e tira a query', async () => {
    await open('/cardapio/produtos?novo=1');
    await click(byLabel('Fechar'));

    expect(router.currentRoute.value.query.novo).toBeUndefined();
    expect(modal()).toBeNull();
  });
});

describe('erro do campo (spec 018)', () => {
  it('nome vazio: o erro aparece no campo, com role="alert"', async () => {
    await open('/cardapio/produtos?novo=1');
    await click(buttons('Criar produto')[0]);

    const alert = field('Nome').closest('label.q-field')!.querySelector('[role="alert"]');
    expect(alert?.textContent).toBeTruthy();
    expect(modal()!.querySelector('.q-field--error')).not.toBeNull();
  });
});

describe('rascunho', () => {
  it('sem rascunho, "Novo produto" abre o modal direto, sem perguntar', async () => {
    await open('/cardapio/produtos');
    await click(buttons('Novo produto')[0]);

    expect(document.body.textContent).not.toContain('Você tem um produto começado');
    expect(modal()).not.toBeNull();
  });

  it('com rascunho, o botão segue "Novo produto" e o clique pergunta; "Continuar" traz o nome', async () => {
    await open('/cardapio/produtos?novo=1');
    await type('Nome', 'Calabresa');
    await click(byLabel('Fechar'));

    expect(readDraft(key())?.values.name).toBe('Calabresa');
    expect(buttons('Novo produto').length).toBeGreaterThan(0);
    await click(buttons('Novo produto')[0]);

    expect(modal()).toBeNull();
    expect(document.body.textContent).toContain('Você tem um produto começado: Calabresa.');
    await click(buttons('Continuar')[0]);

    expect(router.currentRoute.value.query).toEqual({ novo: '1' });
    expect(field('Nome').value).toBe('Calabresa');
  });

  it('rascunho sem nome: a pergunta não leva o nome', async () => {
    await open('/cardapio/produtos');
    writeDraft(key(), { ...toProductForm(staffMenu(), undefined, BEBIDAS), name: ' ' }, false);
    await click(buttons('Novo produto')[0]);

    expect(document.body.textContent).toContain('Você tem um produto começado.');
    expect(document.body.textContent).not.toContain('começado:');
  });

  it('"Começar outro" pelo link da categoria apaga o rascunho e abre vazio, com a categoria', async () => {
    await open('/cardapio/produtos?novo=1');
    await type('Nome', 'Calabresa');
    await click(byLabel('Fechar'));
    const link = [...document.querySelectorAll<HTMLAnchorElement>('.products-card__empty a')].find(
      (a) => a.closest('.products-card')?.textContent?.includes('Combos'),
    )!;
    await click(link);

    expect(modal()).toBeNull();
    expect(document.body.textContent).toContain('Você tem um produto começado: Calabresa.');
    await click(buttons('Começar outro')[0]);

    expect(readDraft(key())).toBeNull();
    expect(router.currentRoute.value.query).toEqual({ novo: '1', categoria: id(24) });
    expect(field('Nome').value).toBe('');
    expect(modal()!.textContent).toContain('Combos');
  });

  it('recarregar com ?novo=1 abre o modal com o rascunho, sem perguntar', async () => {
    await open('/cardapio/produtos?novo=1');
    await type('Nome', 'Calabresa');
    app!.unmount();
    document.body.innerHTML = '';

    await open('/cardapio/produtos?novo=1');
    expect(field('Nome').value).toBe('Calabresa');
    expect(document.body.textContent).not.toContain('Você tem um produto começado');
  });

  it('a foto não volta: o rascunho que tinha foto pede de novo', async () => {
    localStorage.setItem(
      key()!,
      JSON.stringify({
        v: 1,
        savedAt: '2026-12-12T10:00:00.000Z',
        hadPhoto: true,
        values: {
          name: 'Coca',
          description: '',
          categoryId: BEBIDAS,
          featured: false,
          ingredientIds: [],
          priceMode: 'tier',
          tierId: '',
          cells: {},
          variants: [{ id: null, name: 'Único', price: '6', active: true }],
          optionGroupIds: [],
        },
      }),
    );
    await open('/cardapio/produtos?novo=1');

    expect(modal()!.textContent).toContain('Escolha a foto de novo');
  });

  it('categoria que não está mais ativa: volta a padrão e avisa', async () => {
    await open('/cardapio/produtos');
    // Doces (22) está inativa no menu do teste.
    const values = { ...toProductForm(staffMenu(), undefined, id(22)), name: 'Doce antigo' };
    writeDraft(key(), values, false);
    app!.unmount();
    document.body.innerHTML = '';

    await open('/cardapio/produtos?novo=1');

    expect(modal()!.textContent).toContain(
      'Parte do rascunho mudou no cardápio. Confira os campos.',
    );
    expect(field('Nome').value).toBe('Doce antigo');
    expect(field('Categoria').closest('.q-field')?.textContent).toContain('Salgadas');
    expect(modal()!.textContent).not.toContain('Doces');
  });

  it('criar apaga o rascunho: o próximo "Novo produto" abre sem pergunta', async () => {
    await open(`/cardapio/produtos?novo=1&categoria=${BEBIDAS}`);
    await type('Nome', 'Coca');
    await type('Preço', '6');
    await click(buttons('Criar produto')[0]);

    expect(modal()).toBeNull();
    expect(readDraft(key())).toBeNull();
    expect(document.body.textContent).toContain('Produto criado.');
    await click(buttons('Novo produto')[0]);
    expect(document.body.textContent).not.toContain('Você tem um produto começado');
    expect(modal()).not.toBeNull();
  });

  it('criar e cadastrar outro não deixa o produto criado como rascunho', async () => {
    await open(`/cardapio/produtos?novo=1&categoria=${BEBIDAS}`);
    await type('Nome', 'Coca');
    await type('Preço', '6');
    await click(buttons('Criar e cadastrar outro')[0]);
    await new Promise((resolve) => setTimeout(resolve, 600));

    expect(modal()).not.toBeNull();
    expect(readDraft(key())).toBeNull();
  });

  it('"Descartar rascunho" pede confirmação, limpa os campos e apaga o rascunho', async () => {
    await open('/cardapio/produtos?novo=1');
    await type('Nome', 'Calabresa');
    await click(buttons('Descartar rascunho')[0]);

    expect(document.body.textContent).toContain('Descartar o rascunho?');
    expect(field('Nome').value).toBe('Calabresa');
    await click(buttons('Descartar').find((b) => !b.textContent?.includes('rascunho')));

    expect(field('Nome').value).toBe('');
    expect(readDraft(key())).toBeNull();
    expect(buttons('Descartar rascunho')).toHaveLength(0);
  });

  it('outra conta no mesmo restaurante não vê o rascunho', async () => {
    await open('/cardapio/produtos?novo=1');
    await type('Nome', 'Calabresa');
    await click(byLabel('Fechar'));
    app!.unmount();
    document.body.innerHTML = '';

    await open('/cardapio/produtos?novo=1', 'owner', 'account-2');
    expect(field('Nome').value).toBe('');
    expect(readDraft(key('account-1'))?.values.name).toBe('Calabresa');
  });
});
