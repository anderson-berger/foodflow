// Matriz de preços por tamanho: serve às faixas e às opções. Sem Vue.
import type { PizzaSize, PriceTier, StaffPizzaCatalog } from '@foodflow/contracts';
import { formatReais, parseReais } from './money';

export type SizePrice = PriceTier['prices'][number];

/** O que está digitado numa linha. */
export interface PriceRow {
  name: string;
  /** sizeId → texto da célula. */
  cells: Record<string, string>;
}

interface Priced {
  name: string;
  prices: SizePrice[];
}

export const matrixColumns = (catalog: StaffPizzaCatalog): PizzaSize[] =>
  catalog.sizes.filter((size) => size.active);

/** Sem entidade, a linha de criação: tudo vazio. */
export function toPriceRow(entity: Priced | null, columns: PizzaSize[]): PriceRow {
  return {
    name: entity?.name ?? '',
    cells: Object.fromEntries(
      columns.map((size) => {
        const price = entity?.prices.find((stored) => stored.sizeId === size.id);
        return [size.id, price ? formatReais(price.priceCents) : ''];
      }),
    ),
  };
}

/** Vazia também é inválida: todo tamanho ativo precisa de preço (spec 001, 6.3). */
export const cellError = (text: string): string | null =>
  parseReais(text) === null ? 'Valor inválido' : null;

/** O mesmo limite das faixas no contrato. */
export function nameError(name: string, max = 40): string | null {
  const { length } = name.trim();
  return length >= 1 && length <= max ? null : `De 1 a ${max} letras`;
}

/** Os preços das colunas; null se alguma célula é inválida. */
function columnPrices(row: PriceRow, columns: PizzaSize[]): SizePrice[] | null {
  const prices: SizePrice[] = [];
  for (const { id: sizeId } of columns) {
    const priceCents = parseReais(row.cells[sizeId] ?? '');
    if (priceCents === null) return null;
    prices.push({ sizeId, priceCents });
  }
  return prices;
}

/** { name?, prices? } só com o que mudou; null se nada mudou ou se há campo inválido. */
export function priceRowChanges(
  entity: Priced,
  row: PriceRow,
  columns: PizzaSize[],
  maxName = 40,
): { name?: string; prices?: SizePrice[] } | null {
  const typed = columnPrices(row, columns);
  if (!typed || nameError(row.name, maxName)) return null;

  const name = row.name.trim();
  const pricesChanged = typed.some(
    (price) =>
      entity.prices.find((stored) => stored.sizeId === price.sizeId)?.priceCents !==
      price.priceCents,
  );
  const changes = {
    ...(name === entity.name ? {} : { name }),
    // O PATCH substitui tudo: os preços dos tamanhos fora da tela vão junto.
    ...(pricesChanged
      ? {
          prices: [
            ...typed,
            ...entity.prices.filter((stored) => !columns.some((size) => size.id === stored.sizeId)),
          ],
        }
      : {}),
  };
  return Object.keys(changes).length === 0 ? null : changes;
}

/** Para criar: { name, prices } ou null se falta nome ou há célula inválida. */
export function newPriceRowInput(
  row: PriceRow,
  columns: PizzaSize[],
  maxName = 40,
): { name: string; prices: SizePrice[] } | null {
  const prices = columnPrices(row, columns);
  return prices && !nameError(row.name, maxName) ? { name: row.name.trim(), prices } : null;
}

/** Mantém o que foi digitado e ajusta as células às colunas atuais. */
export function keepTyped(typed: PriceRow, fresh: PriceRow): PriceRow {
  return {
    name: typed.name,
    cells: Object.fromEntries(
      Object.entries(fresh.cells).map(([sizeId, text]) => [sizeId, typed.cells[sizeId] ?? text]),
    ),
  };
}

export interface EditedRow {
  /** A versão da entidade quando a linha foi montada. */
  version: number;
  row: PriceRow;
}

/**
 * As linhas depois de uma recarga. Com a mesma versão, a edição não salva continua. Com
 * versão nova (gravada aqui ou por outra pessoa), a linha mostra o que está no banco.
 */
export function syncRows(
  previous: Readonly<Record<string, EditedRow>>,
  entities: readonly (Priced & { id: string; version: number })[],
  columns: PizzaSize[],
): Record<string, EditedRow> {
  return Object.fromEntries(
    entities.map((entity) => {
      const fresh = toPriceRow(entity, columns);
      const old = previous[entity.id];
      const row = old?.version === entity.version ? keepTyped(old.row, fresh) : fresh;
      return [entity.id, { version: entity.version, row }];
    }),
  );
}
