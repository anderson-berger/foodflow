import { describe, expect, it } from 'vitest';
import { FALLBACK_STORE_DOMAIN, storeAddress, storeDomain } from '../tenants/store-address';

describe('storeDomain', () => {
  it('tira o slug do começo do host, com a porta', () => {
    expect(
      storeDomain([{ slug: 'cap-forno', storeUrl: 'http://cap-forno.loja.localhost:9002' }]),
    ).toBe('loja.localhost:9002');
  });

  it('em prod, sem porta', () => {
    expect(storeDomain([{ slug: 'pizza', storeUrl: 'https://pizza.exemplo.com.br/' }])).toBe(
      'exemplo.com.br',
    );
  });

  it('sem restaurantes (ou com URL que não bate), o domínio local', () => {
    expect(storeDomain([])).toBe(FALLBACK_STORE_DOMAIN);
    expect(storeDomain([{ slug: 'a', storeUrl: 'http://outro.exemplo.com' }])).toBe(
      FALLBACK_STORE_DOMAIN,
    );
  });
});

describe('storeAddress', () => {
  it('slug vazio mostra "slug"', () => {
    expect(storeAddress('', 'loja.localhost:9002')).toBe('slug.loja.localhost:9002');
    expect(storeAddress('forno', 'loja.localhost:9002')).toBe('forno.loja.localhost:9002');
  });
});
