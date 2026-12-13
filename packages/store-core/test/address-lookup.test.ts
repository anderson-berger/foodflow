// As regras puras do endereço no checkout (spec 025): sem Vue, sem rede.
import type { CepLookupResult } from '@foodflow/contracts';
import { describe, expect, it } from 'vitest';
import { applyCep, suggestNeighborhood } from '../src/checkout/address-lookup.js';

const result: CepLookupResult = {
  postalCode: '01310100',
  street: 'Avenida Paulista',
  district: 'Bela Vista',
  city: 'São Paulo',
  state: 'SP',
  cityIbgeCode: '3550308',
  location: null,
};

const areas = [
  { id: 'a', name: 'Centro' },
  { id: 'b', name: 'Bela Vista' },
  { id: 'c', name: 'São João' },
];

describe('applyCep', () => {
  it('preenche rua, bairro, cidade e UF', () => {
    expect(applyCep(result)).toEqual({
      street: 'Avenida Paulista',
      district: 'Bela Vista',
      city: 'São Paulo',
      state: 'SP',
    });
  });

  it('CEP de cidade inteira não apaga rua nem bairro: só cidade e UF', () => {
    expect(applyCep({ ...result, street: null, district: null })).toEqual({
      city: 'São Paulo',
      state: 'SP',
    });
  });
});

describe('suggestNeighborhood', () => {
  it('casa com a lista sem diferença de maiúscula', () => {
    expect(suggestNeighborhood('BELA VISTA', areas)).toEqual({ id: 'b' });
  });

  it('casa sem acento, dos dois lados', () => {
    expect(suggestNeighborhood('Sao Joao', areas)).toEqual({ id: 'c' });
    expect(
      suggestNeighborhood('  centro ', [{ id: 'x', name: 'CÊNTRO'.replace('Ê', 'E') }]),
    ).toEqual({ id: 'x' });
    expect(suggestNeighborhood('São João', [{ id: 'z', name: 'sao joao' }])).toEqual({ id: 'z' });
  });

  it('sem correspondência: devolve o bairro do CEP, aparado', () => {
    expect(suggestNeighborhood(' Liberdade ', areas)).toEqual({ unmatched: 'Liberdade' });
  });

  it('ignora a área inativa', () => {
    expect(suggestNeighborhood('Centro', [{ id: 'a', name: 'Centro', active: false }])).toEqual({
      unmatched: 'Centro',
    });
  });

  it('CEP sem bairro não sugere nada', () => {
    expect(suggestNeighborhood(null, areas)).toBeNull();
    expect(suggestNeighborhood('  ', areas)).toBeNull();
  });
});
