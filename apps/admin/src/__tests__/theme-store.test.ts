// @vitest-environment happy-dom
// O store do tema aplica a aparência no :root e cai no padrão sem erro (spec 009b).
import { ApiError } from '@foodflow/api-client';
import { DEFAULT_THEME } from '@foodflow/contracts';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useThemeStore } from '../stores/theme';
import { adminThemeVars } from '../theme/admin-theme';
import { api } from './api-mock';
import { appearance } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

const rootVar = (name: string) => document.documentElement.style.getPropertyValue(name);

beforeEach(() => {
  vi.resetAllMocks();
  setActivePinia(createPinia());
  document.documentElement.removeAttribute('style');
});

describe('useThemeStore', () => {
  it('load com sucesso aplica o tema da API e guarda o logo', async () => {
    api.getAppearance.mockResolvedValue(
      appearance({
        theme: { ...DEFAULT_THEME, primaryColor: 'vinho', font: 'fraunces' },
        logoUrl: '/img/logo.webp',
      }),
    );
    const store = useThemeStore();

    await store.load();

    expect(rootVar('--ff-primary')).toBe('#8D303B');
    expect(rootVar('--ff-font-display')).toContain('Fraunces Variable');
    expect(store.logoUrl).toBe('/img/logo.webp');
  });

  it.each([
    ['403', new ApiError({ status: 403, code: 'forbidden', message: 'Sem permissão' })],
    ['erro de rede', new TypeError('Failed to fetch')],
  ])('load com %s aplica o DEFAULT_THEME, sem lançar', async (_name, failure) => {
    api.getAppearance.mockRejectedValue(failure);
    const store = useThemeStore();

    await expect(store.load()).resolves.toBeUndefined();

    expect(rootVar('--ff-primary')).toBe(adminThemeVars(DEFAULT_THEME)['--ff-primary']);
    expect(store.logoUrl).toBeNull();
  });

  it('apply grava todas as variáveis no documentElement', () => {
    useThemeStore().apply({ ...DEFAULT_THEME, primaryColor: 'petroleo' });

    for (const [name, value] of Object.entries(
      adminThemeVars({ primaryColor: 'petroleo', font: DEFAULT_THEME.font }),
    )) {
      expect(rootVar(name)).toBe(value);
    }
  });
});
