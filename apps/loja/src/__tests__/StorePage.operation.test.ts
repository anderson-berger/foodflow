// A loja com o funcionamento da unidade (spec 005, 13.4: L1 a L5).
import { DEFAULT_THEME, type MenuItemInput, type PublicStore } from '@foodflow/contracts';
import { quoteItem } from '@foodflow/menu-pricing';
import { useCartStore } from '@foodflow/store-core';
import { DEMO_MENU, MENU_ID, FORNO_ALTO_STORE, fakeApi, json } from '@foodflow/store-core/testing';
import { Screen } from 'quasar';
import type { App } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StorePage from '../pages/StorePage.vue';
import { all, get, mountPage, settle, text, setMobile } from './helpers';

type Unit = PublicStore['units'][number];

const base = FORNO_ALTO_STORE.units[0]!;
const STORE_PATH = '/by-host/forno-alto.loja.localhost';
// Hora de parede de São Paulo (UTC-3), em qualquer fuso da máquina.
const at = (days: number, hour: number, minute = 0) => {
  const today = new Date(Date.now() - 3 * 3_600_000); // os campos UTC são os de São Paulo
  return new Date(
    Date.UTC(
      today.getUTCFullYear(),
      today.getUTCMonth(),
      today.getUTCDate() + days,
      hour + 3,
      minute,
    ),
  ).toISOString();
};

const status = (patch: Partial<Unit['status']>): Unit['status'] => ({
  open: false,
  paused: false,
  closesAt: null,
  opensAt: null,
  timeZone: 'America/Sao_Paulo',
  ...patch,
});
const storeWith = (patch: Partial<Unit>): PublicStore => ({
  storeName: 'Forno Alto',
  appearance: { theme: DEFAULT_THEME, logoUrl: null, coverUrl: null },
  featuredCoupon: null,
  units: [{ ...base, ...patch }],
});

let app: App | undefined;

async function openStore(store: PublicStore) {
  const fetch = fakeApi({
    [STORE_PATH]: () => json(store),
    '/menu': () => json(DEMO_MENU),
  });
  const mounted = await mountPage(StorePage);
  app = mounted.app;
  return { fetch, router: mounted.router };
}

let warnings: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warnings = vi.spyOn(console, 'warn');
});
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
  expect(warnings).not.toHaveBeenCalled();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('L1. o cabeçalho com cada estado', () => {
  it.each<[string, Partial<Unit['status']>, string]>([
    ['aberta', { open: true, closesAt: at(0, 23, 30) }, 'Aberta · fecha às 23:30'],
    ['pausada', { paused: true, opensAt: at(0, 21, 10) }, 'Pausada · volta às 21:10'],
    ['fechada, abre hoje', { opensAt: at(0, 23, 59) }, 'Fechada · abre hoje às 23:59'],
    ['fechada, abre noutro dia', { opensAt: at(1, 18) }, 'Fechada · abre amanhã às 18:00'],
    ['sem turno', {}, 'Fechada'],
  ])('%s', async (_name, patch, expected) => {
    await openStore(storeWith({ status: status(patch) }));

    expect(text(get('header'))).toContain(expected);
  });
});

describe('L2. a barra de condições', () => {
  const bar = () => text(get('[aria-label="Condições da loja"]'));

  it('taxa fixa', async () => {
    await openStore(
      storeWith({
        delivery: {
          mode: 'fixed',
          feeCents: 700,
          neighborhoods: [],
          minutes: { min: 45, max: 70 },
        },
      }),
    );

    expect(bar()).toContain('Entrega R$ 7,00');
    expect(bar()).toContain('45–70 min');
    expect(bar()).toContain('Horários e pagamento');
  });

  it('por bairro', async () => {
    const hood = (name: string, feeCents: number) => ({ id: base.id, name, feeCents });
    await openStore(
      storeWith({
        delivery: {
          mode: 'neighborhoods',
          feeCents: null,
          neighborhoods: [hood('Centro', 500), hood('Vila', 300)],
          minutes: null,
        },
      }),
    );

    expect(bar()).toContain('Entrega a partir de R$ 3,00');
  });

  it('só retirada', async () => {
    await openStore(storeWith({ pickup: { enabled: true, minutes: null } }));

    expect(bar()).toContain('Retirada no balcão');
    expect(bar()).not.toContain('Entrega');
  });
});

describe('L3. loja fechada', () => {
  // A barra do carrinho só existe no celular.
  const wide = Screen.lt.md;
  beforeEach(() => {
    setMobile(true);
  });
  afterEach(() => {
    Screen.lt.md = wide;
  });

  it('avisa, e o montador continua acessível', async () => {
    const { router } = await openStore(storeWith({ status: status({}) }));

    expect(text(get('[role="status"]'))).toBe(
      'Estamos fechados. Você pode montar seu pedido e finalizar quando abrirmos.',
    );
    get(`a[href="/montar?produto=${MENU_ID.calabresa}"]`).click();
    await vi.waitFor(() =>
      expect(router.currentRoute.value.fullPath).toBe(`/montar?produto=${MENU_ID.calabresa}`),
    );
  });

  it('fechada, uma pizza entra no carrinho', async () => {
    await openStore(storeWith({ status: status({}) }));
    const input: MenuItemInput = {
      kind: 'sized',
      sizeId: MENU_ID.media,
      parts: [{ position: 0, productId: MENU_ID.calabresa }],
      options: [{ itemId: MENU_ID.semBorda }],
      quantity: 1,
    };
    const result = quoteItem(DEMO_MENU, input);
    if (!result.ok) throw new Error(result.error);
    useCartStore().addItem(input, result.quote);
    await settle();

    expect(text(get('footer button'))).toContain('Ver carrinho');
    expect(text(get('footer .ui-cart__count'))).toBe('1');
    expect(all('[role="status"]')).toHaveLength(1);
  });

  it('aberta, sem aviso', async () => {
    await openStore(storeWith({ status: status({ open: true }) }));

    expect(all('[role="status"]')).toHaveLength(0);
  });
});

describe('L4. o diálogo "Horários e pagamento"', () => {
  it('a semana a partir de hoje, "vira o dia" e as formas por extenso', async () => {
    const today = new Date().getDay();
    await openStore(
      storeWith({
        week: [
          { weekday: today, opensAt: 1080, closesAt: 120 },
          { weekday: (today + 1) % 7, opensAt: 0, closesAt: 0 },
        ],
        payments: { cash: false, pix: true, credit: false, debit: false, mealVoucher: true },
      }),
    );

    [...all('button', get('[aria-label="Condições da loja"]'))]
      .find((button) => text(button).includes('Horários e pagamento'))!
      .click();
    await settle();

    const dialog = get('[role="dialog"]');
    const labels = all('dt', dialog).map((term) => text(term));
    expect(labels).toHaveLength(7);
    expect(labels.slice(0, 2)).toEqual(['Hoje', 'Amanhã']);
    expect(text(dialog)).toContain('18:00 às 02:00 (vira o dia)');
    expect(text(dialog)).toContain('24 horas');
    expect(text(dialog)).toContain('Fechado');
    expect(text(dialog)).toContain('Aceitamos: Pix, Vale-refeição');
  });
});

describe('L5. a recarga', () => {
  it('depois de 60 s a URL da loja é chamada de novo, e para ao desmontar', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { fetch } = await openStore(storeWith({ status: status({ open: true }) }));
    const storeCalls = () =>
      fetch.mock.calls.filter(([url]) => String(url).endsWith(STORE_PATH)).length;
    expect(storeCalls()).toBe(1);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(storeCalls()).toBe(2);

    app?.unmount();
    app = undefined;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(storeCalls()).toBe(2);
  });
});
