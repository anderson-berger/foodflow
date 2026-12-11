import type { MenuItemInput } from '@foodflow/contracts';
import { quoteItem } from '@foodflow/menu-pricing';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCartStore } from '../src/index.js';
import { DEMO_MENU, MENU_ID } from '../testing/index.js';

const FLAVOR = { calabresa: MENU_ID.calabresa, quatroQueijos: MENU_ID.quatroQueijos };

const KEY = 'ff.cart.v3';
const LEGACY_KEY = 'ff.cart.v1';
const HOUR = 60 * 60 * 1000;

function inputOf(productId: string): MenuItemInput {
  return {
    kind: 'sized',
    sizeId: MENU_ID.media,
    parts: [{ position: 0, productId }],
    options: [{ itemId: MENU_ID.semBorda }],
    quantity: 1,
  };
}

function quoteOf(productId: string) {
  const result = quoteItem(DEMO_MENU, inputOf(productId));
  if (!result.ok) throw new Error(result.error);
  return result.quote;
}

/** "Recarregar a página": um Pinia novo lê de novo o que está salvo. */
function reload() {
  setActivePinia(createPinia());
  return useCartStore();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-02T12:00:00Z'));
  setActivePinia(createPinia());
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('carrinho persistente', () => {
  it('C1: recarregar mantém os itens, a ordem e os ids', () => {
    const cart = useCartStore();
    cart.addItem(inputOf(FLAVOR.calabresa), quoteOf(FLAVOR.calabresa));
    cart.addItem(inputOf(FLAVOR.quatroQueijos), quoteOf(FLAVOR.quatroQueijos));

    const again = reload();
    expect(again.items).toEqual(cart.items);
    expect(again.count).toBe(2);
    expect(again.totalCents).toBe(cart.totalCents);
  });

  it('C2: esvaziar apaga a chave', () => {
    const cart = useCartStore();
    cart.addItem(inputOf(FLAVOR.calabresa), quoteOf(FLAVOR.calabresa));
    expect(localStorage.getItem(KEY)).not.toBeNull();
    cart.remove(cart.items[0]!.id);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('C3: vencido (24 h + 1 ms) começa vazio e apaga a chave', () => {
    useCartStore().addItem(inputOf(FLAVOR.calabresa), quoteOf(FLAVOR.calabresa));
    vi.advanceTimersByTime(24 * HOUR + 1);
    expect(reload().count).toBe(0);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('C4: dentro da validade (24 h − 1 min) o item continua', () => {
    useCartStore().addItem(inputOf(FLAVOR.calabresa), quoteOf(FLAVOR.calabresa));
    vi.advanceTimersByTime(24 * HOUR - 60_000);
    expect(reload().count).toBe(1);
  });

  it('C5: a validade conta da última mudança', () => {
    useCartStore().addItem(inputOf(FLAVOR.calabresa), quoteOf(FLAVOR.calabresa));
    vi.advanceTimersByTime(23 * HOUR);
    useCartStore().addItem(inputOf(FLAVOR.quatroQueijos), quoteOf(FLAVOR.quatroQueijos));
    vi.advanceTimersByTime(23 * HOUR);
    expect(reload().count).toBe(2);
  });

  it('C6: JSON inválido começa vazio e apaga a chave', () => {
    localStorage.setItem(KEY, '{não é json');
    expect(reload().count).toBe(0);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('C7: item sem quote.totalCents começa vazio e apaga a chave', () => {
    const broken: Record<string, unknown> = { ...quoteOf(FLAVOR.calabresa) };
    delete broken.totalCents;
    localStorage.setItem(
      KEY,
      JSON.stringify({
        savedAt: Date.now(),
        items: [
          {
            id: 'a',
            kind: 'item',
            input: inputOf(FLAVOR.calabresa),
            quote: broken,
          },
        ],
      }),
    );
    expect(reload().count).toBe(0);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('C8: setItem lançando não impede o add', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    const cart = useCartStore();
    expect(() => cart.addItem(inputOf(FLAVOR.calabresa), quoteOf(FLAVOR.calabresa))).not.toThrow();
    expect(cart.count).toBe(1);
  });

  it('C9: getItem lançando faz o store nascer vazio', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(reload().count).toBe(0);
  });

  it('K1: a chave v1 salva é apagada, e o carrinho abre vazio', () => {
    const quote = quoteOf(FLAVOR.calabresa);
    localStorage.setItem(
      LEGACY_KEY,
      JSON.stringify({
        savedAt: Date.now(),
        items: [{ id: 'old-1', sizeName: 'Média', quote }],
      }),
    );

    expect(reload().count).toBe(0);
    expect(localStorage.getItem(LEGACY_KEY)).toBeNull();
  });

  it('K4: item da v2 sem input descarta o carrinho inteiro', () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        savedAt: Date.now(),
        items: [
          {
            id: 'a',
            kind: 'item',
            quote: quoteOf(FLAVOR.calabresa),
          },
        ],
      }),
    );

    expect(reload().count).toBe(0);
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});
