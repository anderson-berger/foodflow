// O tema do restaurante aplicado no :root pela App (spec 003, 6.2).
import { DEFAULT_THEME, type PublicStore } from '@foodflow/contracts';
import { deriveTheme } from '@foodflow/store-core';
import { DEMO_CATALOG, DEMO_PRODUCT_CATALOG } from '@foodflow/store-core/testing';
import type { App as VueApp } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import AppRoot from '../App.vue';
import { fakeApi, json, mountPage } from './helpers';

const STORE_PATH = '/by-host/forno-alto.loja.localhost';
const store: PublicStore = {
  storeName: 'Forno Alto',
  appearance: {
    theme: { primaryColor: 'anil', background: 'creme', font: 'nunito', radius: 'reto' },
    logoUrl: null,
    coverUrl: null,
  },
  featuredCoupon: null,
  units: [],
};
const style = document.documentElement.style;
const prop = (name: string) => style.getPropertyValue(name);

let app: VueApp | undefined;
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = '';
  style.cssText = '';
});

describe('tema na loja', () => {
  it('T10: antes de a loja carregar, vale o tema padrão', async () => {
    const never = () => new Promise<Response>(() => {});
    fakeApi({
      [STORE_PATH]: never,
      [`${STORE_PATH}/pizza/catalog`]: never,
      [`${STORE_PATH}/products/catalog`]: never,
    });
    ({ app } = await mountPage(AppRoot));
    for (const [name, value] of Object.entries(deriveTheme(DEFAULT_THEME))) {
      expect(prop(name), name).toBe(value);
    }
  });

  it('T9: com a loja carregada, vale o tema dela', async () => {
    fakeApi({
      [STORE_PATH]: () => json(store),
      [`${STORE_PATH}/pizza/catalog`]: () => json(DEMO_CATALOG),
      [`${STORE_PATH}/products/catalog`]: () => json(DEMO_PRODUCT_CATALOG),
    });
    ({ app } = await mountPage(AppRoot));
    expect(document.body.querySelector('h1')).not.toBeNull();
    expect(prop('--ff-primary')).toBe('#2C3D8D');
    expect(prop('--ff-background')).toBe('#FAF5EF');
    expect(prop('--ff-radius-md')).toBe('4px');
  });
});

describe('tokens.css', () => {
  it('T6: o bloco do tema padrão é igual à deriveTheme(DEFAULT_THEME)', () => {
    const css = readFileSync(join(import.meta.dirname, '../css/tokens.css'), 'utf8');
    const block = /Tema padrão[\s\S]*?:root \{([\s\S]*?)\}/.exec(css)?.[1] ?? '';
    const found: Record<string, string> = {};
    for (const m of block.matchAll(/(--ff-[\w-]+):\s*([^;]+);/g)) found[m[1]!] = m[2]!.trim();
    const expected = Object.fromEntries(
      Object.entries(deriveTheme(DEFAULT_THEME)).map(([k, v]) => [
        k,
        /^#/.test(v) ? v.toLowerCase() : v,
      ]),
    );
    expect(found).toEqual(expected);
  });
});
