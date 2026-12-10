import { describe, expect, it } from 'vitest';
import { LOCAL_STORE_PORT, storeUrl } from '../platform-admin.mapper.js';

describe('storeUrl', () => {
  const host = 'forno-alto.loja.localhost';

  it('em local, leva a porta da loja: o "Abrir loja" abre a loja do dev', () => {
    expect(storeUrl('local', host)).toBe(`http://${host}:${LOCAL_STORE_PORT}`);
  });

  it('em teste, sem porta', () => {
    expect(storeUrl('test', host)).toBe(`http://${host}`);
  });

  it.each(['stage', 'prod'] as const)('em %s, https e sem porta', (env) => {
    expect(storeUrl(env, 'forno-alto.foodflow.com.br')).toBe('https://forno-alto.foodflow.com.br');
  });
});
