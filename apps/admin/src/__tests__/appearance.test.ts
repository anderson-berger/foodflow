// Aparência (spec 007, seção 9): estado da página.
import { ApiError } from '@foodflow/api-client';
import { ERRORS, ROLE_PERMISSIONS, ROLES } from '@foodflow/contracts';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONFLICT_MESSAGE, useAppearance } from '../modules/appearance/useAppearance';
import { useSessionStore } from '../stores/session';
import { api } from './api-mock';
import { appearance, meAs } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

beforeEach(() => {
  vi.resetAllMocks();
  setActivePinia(createPinia());
});

async function loaded(role: Parameters<typeof meAs>[0] = 'owner') {
  api.me.mockResolvedValue(meAs(role));
  await useSessionStore().load();
  api.getAppearance.mockResolvedValue(appearance());
  const state = useAppearance();
  await state.load();
  return state;
}

const apiError = (status: number, code: keyof typeof ERRORS) =>
  new ApiError({ status, code, message: ERRORS[code].message });

describe('useAppearance', () => {
  it('A5: load traz o tema, as URLs e o version', async () => {
    const state = await loaded();

    expect(api.getAppearance).toHaveBeenCalledTimes(1);
    expect(state.appearance.value).toEqual(appearance());
  });

  it('A6: o version do tema é o da última resposta, mesmo depois de trocar o logo', async () => {
    const state = await loaded();
    const { theme } = appearance();
    api.putAppearanceTheme.mockResolvedValue(appearance({ version: 1 }));

    await state.saveTheme(theme);
    expect(api.putAppearanceTheme).toHaveBeenLastCalledWith({ ...theme, version: 0 });

    api.putAppearanceImage.mockResolvedValue(appearance({ version: 2, logoUrl: '/l.webp' }));
    await state.setImage('logo', 'tmp/k');
    expect(api.putAppearanceImage).toHaveBeenCalledWith('logo', { key: 'tmp/k' });

    await state.saveTheme(theme);
    expect(api.putAppearanceTheme).toHaveBeenLastCalledWith({ ...theme, version: 2 });
  });

  it('A7: version_conflict recarrega e avisa, sem erro', async () => {
    const state = await loaded();
    api.putAppearanceTheme.mockRejectedValue(apiError(409, 'version_conflict'));

    await expect(state.saveTheme(appearance().theme)).resolves.toBe(false);

    expect(api.getAppearance).toHaveBeenCalledTimes(2);
    expect(state.notice.value).toBe(CONFLICT_MESSAGE);
    expect(state.error.value).toBeNull();
  });

  it('A8: remover a capa limpa o coverUrl; erro na confirmação não muda o estado', async () => {
    api.getAppearance.mockResolvedValue(appearance({ coverUrl: '/c.webp', version: 1 }));
    api.me.mockResolvedValue(meAs('owner'));
    await useSessionStore().load();
    const state = useAppearance();
    await state.load();
    api.deleteAppearanceImage.mockResolvedValue(appearance({ version: 2 }));

    await state.removeImage('cover');

    expect(api.deleteAppearanceImage).toHaveBeenCalledWith('cover');
    expect(state.appearance.value?.coverUrl).toBeNull();

    const before = state.appearance.value;
    api.putAppearanceImage.mockRejectedValue(apiError(422, 'image_dimensions_invalid'));

    await expect(state.setImage('cover', 'tmp/k')).resolves.toBe(false);

    expect(state.error.value).toBe(`${ERRORS.image_dimensions_invalid.message}.`);
    expect(state.appearance.value).toBe(before);
  });

  it('A9: canManage segue o catalog.manage do papel', async () => {
    for (const role of ROLES) {
      setActivePinia(createPinia());
      const state = await loaded(role);
      expect(state.canManage.value).toBe(ROLE_PERMISSIONS[role].includes('catalog.manage'));
    }
    const without = ROLES.find((role) => !ROLE_PERMISSIONS[role].includes('catalog.manage'))!;
    setActivePinia(createPinia());
    expect((await loaded(without)).canManage.value).toBe(false);
  });
});
