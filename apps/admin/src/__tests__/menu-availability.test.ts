// @vitest-environment happy-dom
// O esgotado na lista (spec 016): regras puras, Produtos, Adicionais e a aba Esgotado.
import { ApiError } from '@foodflow/api-client';
import { ERRORS, type CatalogSettings, type StaffMenu } from '@foodflow/contracts';
import { createPinia, setActivePinia, type Pinia } from 'pinia';
import { QLayout, QPageContainer, Quasar } from 'quasar';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick, type App } from 'vue';
import { RouterView, createMemoryHistory, createRouter, type Router } from 'vue-router';
import {
  availabilityLabel,
  optionCanSoldOut,
  productCanSoldOut,
  soldOutLabel,
  soldOutText,
  soldOutVariants,
} from '../modules/menu/availability';
import { menuRoutes } from '../modules/menu/routes';
import { CONFLICT_MESSAGE } from '../modules/menu/useMenuConfig';
import { useSessionStore } from '../stores/session';
import { api } from './api-mock';
import { meAs } from './fixtures';
import { category, id, optionGroup, product, staffMenu, variant } from './menu-fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

const BEBIDAS = id(23);
const stamps = { createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
const off = { soldOut: false, until: null };
const settings: CatalogSettings = {
  soldOutMode: 'next_day',
  version: 3,
  createdAt: null,
  updatedAt: null,
};

const coke = (extra = {}) =>
  product(100, {
    categoryId: BEBIDAS,
    name: 'Coca-Cola',
    variants: [
      variant(80, { productId: id(100), name: 'Lata 350 ml', priceCents: 600 }),
      variant(81, { productId: id(100), name: '2 L', priceCents: 1200 }),
    ],
    ...extra,
  });

const item = (n: number, name: string | null, extra = {}) => ({
  id: id(n),
  groupId: id(51),
  name,
  priceCents: 300,
  prices: [],
  variantId: null,
  sort: n,
  active: true,
  availability: off,
  version: 1,
  ...stamps,
  ...extra,
});

function menu(): StaffMenu {
  return staffMenu({
    products: [
      coke(),
      product(101, {
        categoryId: BEBIDAS,
        name: 'Pudim',
        variants: [variant(82, { productId: id(101) })],
      }),
      product(102, {
        categoryId: BEBIDAS,
        name: 'Fora',
        active: false,
        variants: [variant(83), variant(84)],
      }),
    ],
    optionGroups: [
      optionGroup(51, {
        name: 'Calda extra',
        items: [
          item(60, 'Chocolate'),
          item(61, 'Morango', { active: false }),
          item(62, null, { variantId: id(81) }),
        ] as never,
      }),
    ],
  });
}

describe('regras do esgotado', () => {
  it('M4: com until, a hora de São Paulo', () => {
    expect(availabilityLabel({ soldOut: true, until: '2026-12-04T08:00:00.000Z' })).toBe(
      'Volta às 05:00',
    );
  });

  it('M5: esgotado sem until → "Até reativar"; não esgotado → null', () => {
    expect(availabilityLabel({ soldOut: true, until: null })).toBe('Até reativar');
    expect(availabilityLabel({ soldOut: false, until: null })).toBeNull();
    expect(soldOutText({ soldOut: true, until: null })).toBe('Esgotado · Até reativar');
    expect(soldOutText(off)).toBeNull();
  });

  it('a variação só ganha linha com mais de uma ativa', () => {
    expect(soldOutVariants(coke()).map((entry) => entry.name)).toEqual(['Lata 350 ml', '2 L']);
    expect(soldOutVariants(menu().products[1]!)).toEqual([]);
    const oneActive = coke({
      variants: [variant(80, { name: 'A' }), variant(81, { name: 'B', active: false })],
    });
    expect(soldOutVariants(oneActive)).toEqual([]);
  });

  it('produto inativo ou de categoria inativa não tem interruptor', () => {
    expect(productCanSoldOut(coke(), category(23))).toBe(true);
    expect(productCanSoldOut(coke({ active: false }), category(23))).toBe(false);
    expect(productCanSoldOut(coke(), category(23, { active: false }))).toBe(false);
  });

  it('opção de combo, inativa ou de grupo inativo não tem interruptor', () => {
    const group = optionGroup(51);
    expect(optionCanSoldOut(item(60, 'Chocolate') as never, group)).toBe(true);
    expect(optionCanSoldOut(item(61, 'Morango', { active: false }) as never, group)).toBe(false);
    expect(optionCanSoldOut(item(62, null, { variantId: id(81) }) as never, group)).toBe(false);
    expect(
      optionCanSoldOut(item(60, 'Chocolate') as never, optionGroup(51, { active: false })),
    ).toBe(false);
  });

  it('o rótulo da variação leva o nome do produto', () => {
    expect(soldOutLabel('2 L', 'Coca-Cola')).toBe('Coca-Cola 2 L: esgotado');
    expect(soldOutLabel('Pudim')).toBe('Pudim: esgotado');
  });
});

/** O Quasar decide "celular" pela largura da janela. */
const setViewport = (width: number) =>
  (
    window as unknown as {
      happyDOM: { setViewport: (size: { width: number; height: number }) => void };
    }
  ).happyDOM.setViewport({ width, height: 800 });

let app: App | undefined;
let router: Router;
let pinia: Pinia;

beforeEach(() => {
  for (const mock of Object.values(api)) mock.mockReset();
  pinia = createPinia();
  setActivePinia(pinia);
  setViewport(1024);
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

async function open(url: string, role: Parameters<typeof meAs>[0], staff = menu()) {
  api.me.mockResolvedValue(meAs(role));
  await useSessionStore().load();
  api.getStaffMenu.mockResolvedValue(staff);
  api.getCatalogSettings.mockResolvedValue(settings);
  api.setAvailability.mockResolvedValue({});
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

const sw = (name: string) => document.querySelector<HTMLElement>(`[aria-label="${name}"]`);
const disabled = (name: string) => sw(name)!.getAttribute('aria-disabled') === 'true';
async function flip(name: string) {
  sw(name)!.click();
  await settle();
}

describe('Produtos', () => {
  it('esgotar o produto e a variação chama o setAvailability com o alvo certo e recarrega', async () => {
    await open('/cardapio/produtos', 'owner');
    api.getStaffMenu.mockClear();

    await flip('Coca-Cola: esgotado');
    expect(api.setAvailability).toHaveBeenLastCalledWith({
      target: 'menu_product',
      id: id(100),
      soldOut: true,
    });
    expect(api.getStaffMenu).toHaveBeenCalledTimes(1);

    await flip('Coca-Cola 2 L: esgotado');
    expect(api.setAvailability).toHaveBeenLastCalledWith({
      target: 'menu_variant',
      id: id(81),
      soldOut: true,
    });
  });

  it('uma linha por variação ativa, só no produto com mais de uma; produto inativo sem interruptor', async () => {
    await open('/cardapio/produtos', 'owner');

    expect(sw('Coca-Cola Lata 350 ml: esgotado')).not.toBeNull();
    expect(sw('Coca-Cola 2 L: esgotado')).not.toBeNull();
    expect(sw('Pudim: esgotado')).not.toBeNull();
    expect(document.querySelector('[aria-label^="Pudim "]')).toBeNull();
    expect(sw('Fora: esgotado')).toBeNull();
    expect(sw('Fora: ativo')).not.toBeNull();
  });

  it('o item esgotado mostra a etiqueta com a volta', async () => {
    const soldOut = menu();
    const [first] = soldOut.products[0]!.variants.slice(1);
    soldOut.products[0]!.variants[1] = {
      ...first!,
      availability: { soldOut: true, until: '2026-12-13T08:00:00.000Z' },
    };
    const root = await open('/cardapio/produtos', 'owner', soldOut);

    expect(root.textContent).toContain('Esgotado · Volta às 05:00');
  });

  it('sem esgotado, não há etiqueta', async () => {
    const root = await open('/cardapio/produtos', 'owner');

    expect(root.textContent).not.toContain('Esgotado · ');
  });

  it('atendente: o esgotado liga, ativo e destaque ficam desabilitados', async () => {
    await open('/cardapio/produtos', 'attendant');

    expect(disabled('Coca-Cola: esgotado')).toBe(false);
    expect(disabled('Coca-Cola 2 L: esgotado')).toBe(false);
    expect(disabled('Coca-Cola: ativo')).toBe(true);
    expect(
      document.querySelector<HTMLButtonElement>('[aria-label="Destacar Coca-Cola"]')!.disabled,
    ).toBe(true);
    expect(document.body.textContent).not.toContain('Novo produto');
    await flip('Coca-Cola: esgotado');
    expect(api.setAvailability).toHaveBeenCalledTimes(1);
  });

  it('celular: o esgotado do produto está no "⋯" e a variação tem chave com rótulo', async () => {
    setViewport(390);
    const root = await open('/cardapio/produtos', 'attendant');

    expect(root.querySelector('.prow-list')).not.toBeNull();
    expect(sw('Coca-Cola: esgotado')).toBeNull();
    expect(disabled('Coca-Cola 2 L: esgotado')).toBe(false);
    expect(root.textContent).toContain('Esgotado');
    await flip('Coca-Cola 2 L: esgotado');
    expect(api.setAvailability).toHaveBeenLastCalledWith({
      target: 'menu_variant',
      id: id(81),
      soldOut: true,
    });
  });
});

describe('Configuração › Adicionais', () => {
  it('opção comum esgota por menu_option; combo mostra "Segue o produto"; inativa sem chave', async () => {
    const root = await open('/cardapio/configuracao?aba=adicionais', 'owner');

    expect(root.textContent).toContain('Segue o produto');
    expect(sw('Morango: esgotado')).toBeNull();
    expect(sw('Morango: ativa')).not.toBeNull();
    await flip('Chocolate: esgotado');
    expect(api.setAvailability).toHaveBeenCalledWith({
      target: 'menu_option',
      id: id(60),
      soldOut: true,
    });
  });

  it('atendente: esgotado habilitado, ativa desabilitada', async () => {
    await open('/cardapio/configuracao?aba=adicionais', 'attendant');

    expect(disabled('Chocolate: esgotado')).toBe(false);
    expect(disabled('Chocolate: ativa')).toBe(true);
  });
});

describe('Configuração › Esgotado', () => {
  const radios = () => [...document.querySelectorAll<HTMLElement>('[role="radio"]')];

  it('o dono troca o modo e o put manda o version lido', async () => {
    api.putCatalogSettings.mockResolvedValue({});
    await open('/cardapio/configuracao?aba=esgotado', 'owner');
    expect(radios()).toHaveLength(2);

    radios()[1]!.click();
    await settle();

    expect(api.putCatalogSettings).toHaveBeenCalledWith({ version: 3, soldOutMode: 'manual' });
  });

  it('409: recarrega e avisa', async () => {
    await open('/cardapio/configuracao?aba=esgotado', 'owner');
    api.putCatalogSettings.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'version_conflict',
        message: ERRORS.version_conflict.message,
      }),
    );

    radios()[1]!.click();
    await settle();

    expect(document.body.textContent).toContain(CONFLICT_MESSAGE);
  });

  it('o atendente lê o modo e não vê as opções', async () => {
    await open('/cardapio/configuracao?aba=esgotado', 'attendant');

    expect(radios()).toHaveLength(0);
    expect(document.body.textContent).toContain('Esgotado volta: Às 05:00 do dia seguinte');
  });
});

describe('rota antiga', () => {
  it('/cardapio/disponibilidade leva a Produtos', async () => {
    await open('/cardapio/disponibilidade', 'owner');

    expect(router.currentRoute.value.path).toBe('/cardapio/produtos');
  });
});
