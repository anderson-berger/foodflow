// Regras da matriz de preços (001/T17).
import { describe, expect, it } from 'vitest';
import {
  cellError,
  matrixColumns,
  newPriceRowInput,
  priceRowChanges,
  syncRows,
  toPriceRow,
} from '../modules/pizza-catalog/price-matrix';
import { pizzaSize, staffCatalog } from './fixtures';

const OLD = { sizeId: 'size-broto', priceCents: 2990 };

/** O staffCatalog com um tamanho inativo que tem preço na primeira faixa. */
function catalogWithInactive() {
  const catalog = staffCatalog();
  catalog.sizes.unshift(pizzaSize({ id: OLD.sizeId, name: 'Broto', active: false, sort: 5 }));
  catalog.tiers[0]!.prices.unshift(OLD);
  return catalog;
}

const catalog = catalogWithInactive();
const columns = matrixColumns(catalog);
const tier = catalog.tiers[0]!;

const edited = (cells: Record<string, string> = {}, name = tier.name) => {
  const row = toPriceRow(tier, columns);
  return { name, cells: { ...row.cells, ...cells } };
};

describe('colunas e linhas', () => {
  it('só os tamanhos ativos, na ordem do catálogo', () => {
    expect(columns.map((size) => size.name)).toEqual(['Média', 'Grande']);
  });

  it('as células começam com o preço gravado', () => {
    expect(toPriceRow(tier, columns)).toEqual({
      name: 'Tradicional',
      cells: { 'size-media': '49,90', 'size-grande': '64,90' },
    });
  });

  it('sem preço, ou numa linha nova, a célula começa vazia', () => {
    expect(toPriceRow({ name: 'X', prices: [] }, columns).cells['size-media']).toBe('');
    expect(toPriceRow(null, columns)).toEqual({
      name: '',
      cells: { 'size-media': '', 'size-grande': '' },
    });
  });
});

describe('cellError', () => {
  it.each(['', 'abc', '-1', '1,234'])('%j é inválido', (text) => {
    expect(cellError(text)).toBe('Valor inválido');
  });

  it.each(['0', '49,9', '52.00'])('%j é válido', (text) => {
    expect(cellError(text)).toBeNull();
  });
});

describe('priceRowChanges', () => {
  it('compara em centavos: "49,9" não é mudança', () => {
    expect(priceRowChanges(tier, edited({ 'size-media': '49,9' }), columns)).toBeNull();
  });

  it('só o nome → { name }, sem prices', () => {
    expect(priceRowChanges(tier, edited({}, ' Clássica '), columns)).toEqual({ name: 'Clássica' });
  });

  it('uma célula → prices inteiro, com o preço do tamanho inativo', () => {
    expect(priceRowChanges(tier, edited({ 'size-media': '52,00' }), columns)).toEqual({
      prices: [
        { sizeId: 'size-media', priceCents: 5200 },
        { sizeId: 'size-grande', priceCents: 6490 },
        OLD,
      ],
    });
  });

  it('preencher uma célula que não tinha preço é mudança', () => {
    const unpriced = { name: 'X', prices: [] };
    const row = { name: 'X', cells: { 'size-media': '0', 'size-grande': '1' } };

    expect(priceRowChanges(unpriced, row, columns)?.prices).toHaveLength(2);
  });

  it.each(['', 'abc'])('com uma célula %j → null, mesmo com o nome mudado', (text) => {
    expect(priceRowChanges(tier, edited({ 'size-grande': text }, 'Nova'), columns)).toBeNull();
  });

  it.each(['', '   ', 'x'.repeat(41)])('com o nome %j → null', (name) => {
    expect(priceRowChanges(tier, edited({ 'size-media': '52' }, name), columns)).toBeNull();
  });
});

describe('newPriceRowInput', () => {
  const complete = { name: ' Premium ', cells: { 'size-media': '60', 'size-grande': '80,5' } };

  it('completa → { name, prices } só com os tamanhos ativos', () => {
    expect(newPriceRowInput(complete, columns)).toEqual({
      name: 'Premium',
      prices: [
        { sizeId: 'size-media', priceCents: 6000 },
        { sizeId: 'size-grande', priceCents: 8050 },
      ],
    });
  });

  it('sem nome → null', () => {
    expect(newPriceRowInput({ ...complete, name: ' ' }, columns)).toBeNull();
  });

  it('com uma célula vazia → null', () => {
    const row = { name: 'Premium', cells: { 'size-media': '60', 'size-grande': '' } };

    expect(newPriceRowInput(row, columns)).toBeNull();
  });
});

describe('syncRows: depois de uma recarga', () => {
  /** Duas linhas montadas e ambas com uma edição não salva. */
  function editing() {
    const rows = syncRows({}, catalog.tiers, columns);
    rows['tier-tradicional']!.row.cells['size-media'] = '52,00';
    rows['tier-especial']!.row.name = 'Especial da casa';
    return rows;
  }

  it('a linha gravada mostra o banco; a outra mantém a edição', () => {
    const reloaded = structuredClone(catalog.tiers);
    reloaded[0] = { ...reloaded[0]!, version: 2, name: 'De outra pessoa' };

    const rows = syncRows(editing(), reloaded, columns);

    expect(rows['tier-tradicional']).toEqual({
      version: 2,
      row: toPriceRow(reloaded[0], columns),
    });
    expect(rows['tier-especial']!.row.name).toBe('Especial da casa');
  });

  it('um tamanho ativado vira coluna sem apagar o que foi digitado', () => {
    const more = matrixColumns({
      ...catalog,
      sizes: catalog.sizes.map((size) => ({ ...size, active: true })),
    });

    const rows = syncRows(editing(), catalog.tiers, more);

    expect(rows['tier-tradicional']!.row.cells).toEqual({
      'size-broto': '29,90',
      'size-media': '52,00',
      'size-grande': '64,90',
    });
  });

  it('um tamanho desativado sai das colunas', () => {
    const rows = syncRows(editing(), catalog.tiers, columns.slice(0, 1));

    expect(rows['tier-tradicional']!.row.cells).toEqual({ 'size-media': '52,00' });
  });

  it('uma faixa nova entra, e a que sumiu sai', () => {
    const rows = syncRows(editing(), catalog.tiers.slice(1), columns);

    expect(Object.keys(rows)).toEqual(['tier-especial']);
  });
});
