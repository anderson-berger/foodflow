// Formulário do produto do cardápio novo (spec 013, 4.3 a 4.5): valores da tela ↔ contrato.
// Moldes: modules/pizza-catalog/flavor-form.ts, modules/product-catalog/product-form.ts e
// variant-form.ts, sem importar nenhum dos três.
import {
  FlavorColor,
  type CreateMenuProductInput,
  type CreateMenuVariantInput,
  type MenuCategory,
  type MenuGrid,
  type MenuIngredient,
  type MenuOptionGroup,
  type MenuProduct,
  type StaffMenu,
  type UpdateMenuProductInput,
  type UpdateMenuVariantInput,
} from '@foodflow/contracts';
import { formatReais, parseReais } from './money';
import { groupsForCategory } from './option-form';
import { normalizeSearch } from './product-list';

/** O rótulo da linha que já vem aberta numa categoria sem grade. */
export const DEFAULT_VARIANT_NAME = 'Único';
/** O valor inicial do input de cor do navegador, para quem toca em "Escolher cor". */
export const PICKER_START = '#000000';
export const MAX_VARIANTS = 10;

export interface VariantRow {
  /** null: linha nova, ainda não gravada. */
  id: string | null;
  name: string;
  price: string;
  active: boolean;
}

export type PriceMode = 'tier' | 'own';

export interface ProductFormValues {
  name: string;
  description: string;
  categoryId: string;
  featured: boolean;
  color: string | null;
  ingredientIds: string[];
  /** Com grade: faixa ou preço próprio. */
  priceMode: PriceMode;
  tierId: string;
  /** Preço próprio: sizeId → texto da célula. */
  cells: Record<string, string>;
  /** Sem grade: as variações, na ordem da tela. */
  variants: VariantRow[];
  optionGroupIds: string[];
}

// Categoria e grade

export const categoryOf = (menu: StaffMenu, categoryId: string): MenuCategory | null =>
  menu.categories.find((category) => category.id === categoryId) ?? null;

/** A grade da categoria; null sem grade ou sem categoria. */
export function gridOfCategory(menu: StaffMenu, categoryId: string): MenuGrid | null {
  const gridId = categoryOf(menu, categoryId)?.gridId;
  return menu.grids.find((grid) => grid.id === gridId) ?? null;
}

/** A cor só vale no desenho da divisão: a grade precisa dividir em algum tamanho. */
export const showsColor = (grid: MenuGrid | null): boolean =>
  grid !== null && grid.sizes.some((size) => size.maxParts > 1);

/**
 * As categorias do seletor. Produto que já existe: só as da mesma grade (ou, sem grade, as sem
 * grade), mais a atual. Produto novo: todas as ativas. `product` null: produto novo.
 */
export function allowedCategories(menu: StaffMenu, product: MenuProduct | null): MenuCategory[] {
  const current = product ? categoryOf(menu, product.categoryId) : null;
  return menu.categories.filter((category) => {
    if (category.id === current?.id) return true;
    if (!category.active) return false;
    return current === null || category.gridId === current.gridId;
  });
}

/** O produto novo abre na categoria pedida, ou na primeira ativa. */
export function defaultCategoryId(menu: StaffMenu, wanted?: string): string {
  const requested = wanted ? categoryOf(menu, wanted) : null;
  return requested?.id ?? menu.categories.find((category) => category.active)?.id ?? '';
}

/** O preço de um produto sem preço escolhido: o que a categoria pede. */
function blankPrice(
  menu: StaffMenu,
  categoryId: string,
): Pick<ProductFormValues, 'priceMode' | 'tierId' | 'cells' | 'variants'> {
  const category = categoryOf(menu, categoryId);
  const grid = gridOfCategory(menu, categoryId);
  return {
    priceMode: grid && menu.tiers.every((tier) => tier.gridId !== grid.id) ? 'own' : 'tier',
    tierId: '',
    cells: Object.fromEntries((grid?.sizes ?? []).map((size) => [size.id, ''])),
    variants:
      category && !grid ? [{ id: null, name: DEFAULT_VARIANT_NAME, price: '', active: true }] : [],
  };
}

/** Trocar a categoria; se a grade muda, a seção de preço recomeça (só acontece em produto novo). */
export function changeCategory(
  menu: StaffMenu,
  values: ProductFormValues,
  categoryId: string,
): ProductFormValues {
  const before = categoryOf(menu, values.categoryId)?.gridId ?? null;
  const after = categoryOf(menu, categoryId)?.gridId ?? null;
  const price = before === after && values.categoryId !== '' ? {} : blankPrice(menu, categoryId);
  return { ...values, ...price, categoryId };
}

// Valores iniciais

/** Antes da carga do cardápio: tudo vazio. */
export const emptyForm = (): ProductFormValues => ({
  name: '',
  description: '',
  categoryId: '',
  featured: false,
  color: null,
  ingredientIds: [],
  priceMode: 'tier',
  tierId: '',
  cells: {},
  variants: [],
  optionGroupIds: [],
});

/** Sem produto, os valores de um novo na categoria dada. */
export function toProductForm(
  menu: StaffMenu,
  product?: MenuProduct,
  categoryId = '',
): ProductFormValues {
  if (!product) {
    return {
      name: '',
      description: '',
      categoryId,
      featured: false,
      color: null,
      ingredientIds: [],
      ...blankPrice(menu, categoryId),
      optionGroupIds: [],
    };
  }
  const grid = gridOfCategory(menu, product.categoryId);
  const own = new Map(product.prices.map((price) => [price.sizeId, price.priceCents]));
  return {
    name: product.name,
    description: product.description,
    categoryId: product.categoryId,
    featured: product.featured,
    color: product.color,
    ingredientIds: [...product.ingredientIds],
    priceMode: product.tierId ? 'tier' : 'own',
    tierId: product.tierId ?? '',
    cells: Object.fromEntries(
      (grid?.sizes ?? []).map((size) => {
        const cents = own.get(size.id);
        return [size.id, cents === undefined ? '' : formatReais(cents)];
      }),
    ),
    variants: product.variants.map((variant) => ({
      id: variant.id,
      name: variant.name,
      price: formatReais(variant.priceCents),
      active: variant.active,
    })),
    optionGroupIds: [...product.optionGroupIds],
  };
}

/** Cópia profunda, para guardar o que foi gravado e saber se a tela mudou. */
export const cloneForm = (values: ProductFormValues): ProductFormValues => ({
  ...values,
  ingredientIds: [...values.ingredientIds],
  cells: { ...values.cells },
  variants: values.variants.map((row) => ({ ...row })),
  optionGroupIds: [...values.optionGroupIds],
});

export const isDirty = (current: ProductFormValues, saved: ProductFormValues): boolean =>
  JSON.stringify(current) !== JSON.stringify(saved);

// Ingredientes e descrição

/** O ingrediente de mesmo nome (sem diferença de caixa e acento), como a API compara. */
export function findIngredient(
  ingredients: readonly MenuIngredient[],
  name: string,
): MenuIngredient | null {
  const wanted = normalizeSearch(name);
  return ingredients.find((ingredient) => normalizeSearch(ingredient.name) === wanted) ?? null;
}

const lowerFirst = (text: string): string =>
  /^\p{Lu}\p{Ll}/u.test(text) ? text.charAt(0).toLocaleLowerCase('pt-BR') + text.slice(1) : text;

/** "Mussarela, calabresa e cebola.": os nomes em frase, no máximo 300 letras. */
export function suggestDescription(names: readonly string[]): string {
  const parts = names
    .map((name) => name.trim())
    .filter((name) => name !== '')
    .map((name, index) => (index === 0 ? name : lowerFirst(name)));
  if (parts.length === 0) return '';
  const last = parts[parts.length - 1]!;
  const sentence = parts.length === 1 ? last : `${parts.slice(0, -1).join(', ')} e ${last}`;
  return `${sentence}.`.slice(0, 300);
}

// Adicionais

/** Os grupos que o produto aceita (C4), pela grade da categoria dele. */
export const groupsForProductCategory = (menu: StaffMenu, categoryId: string): MenuOptionGroup[] =>
  groupsForCategory(menu.optionGroups, categoryOf(menu, categoryId)?.gridId ?? null);

/** Os grupos que o produto herda da categoria, na ordem da ligação. */
export function inheritedGroups(menu: StaffMenu, categoryId: string): MenuOptionGroup[] {
  const ids = categoryOf(menu, categoryId)?.optionGroupIds ?? [];
  return ids.flatMap((id) => menu.optionGroups.filter((group) => group.id === id));
}

// Erros

const inRange = (text: string, min: number, max: number) =>
  text.trim().length >= min && text.trim().length <= max;

/**
 * Erro por campo: 'name', 'description', 'categoryId', 'tierId', 'variants',
 * `cell:<sizeId>`, `variant:<índice>:name` e `variant:<índice>:price`.
 */
export function productFormErrors(
  values: ProductFormValues,
  menu: StaffMenu,
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!inRange(values.name, 1, 60)) errors.name = 'De 1 a 60 letras';
  if (values.description.trim().length > 300) errors.description = 'No máximo 300 letras';
  if (values.color !== null && !FlavorColor.safeParse(values.color).success) {
    errors.color = 'Use uma cor no formato #rrggbb';
  }
  if (categoryOf(menu, values.categoryId) === null) {
    errors.categoryId = 'Escolha a categoria';
    return errors;
  }
  const grid = gridOfCategory(menu, values.categoryId);
  if (grid && values.priceMode === 'tier') {
    if (values.tierId === '') errors.tierId = 'Escolha a faixa';
  } else if (grid) {
    for (const size of grid.sizes) {
      const text = values.cells[size.id] ?? '';
      if (text.trim() === '' ? size.active : parseReais(text) === null) {
        errors[`cell:${size.id}`] = 'Informe o preço';
      }
    }
  } else {
    if (values.variants.length < 1) errors.variants = 'Cadastre pelo menos uma variação';
    if (values.variants.length > MAX_VARIANTS) errors.variants = `No máximo ${MAX_VARIANTS}`;
    values.variants.forEach((row, index) => {
      if (!inRange(row.name, 1, 40)) errors[`variant:${index}:name`] = 'De 1 a 40 letras';
      if (parseReais(row.price) === null) errors[`variant:${index}:price`] = 'Informe o preço';
    });
  }
  return errors;
}

// Entradas da API

/** Os preços digitados por tamanho; célula vazia fica de fora (a API cobra os tamanhos ativos). */
export function ownPrices(values: ProductFormValues): { sizeId: string; priceCents: number }[] {
  return Object.entries(values.cells).flatMap(([sizeId, text]) => {
    const priceCents = parseReais(text);
    return priceCents === null ? [] : [{ sizeId, priceCents }];
  });
}

const colorOf = (values: ProductFormValues, menu: StaffMenu): string | null =>
  showsColor(gridOfCategory(menu, values.categoryId)) ? values.color : null;

/** Só com o formulário válido. As variações e os ingredientes vão no próprio create. */
export function toCreateProduct(
  values: ProductFormValues,
  menu: StaffMenu,
): CreateMenuProductInput {
  const grid = gridOfCategory(menu, values.categoryId);
  const price = !grid
    ? {
        variants: values.variants.map((row) => ({
          name: row.name.trim(),
          priceCents: parseReais(row.price) ?? 0,
        })),
      }
    : values.priceMode === 'tier'
      ? { tierId: values.tierId }
      : { prices: ownPrices(values) };
  return {
    categoryId: values.categoryId,
    name: values.name.trim(),
    description: values.description.trim(),
    color: colorOf(values, menu),
    featured: values.featured,
    ingredientIds: [...values.ingredientIds],
    ...price,
  };
}

const samePrices = (
  a: readonly { sizeId: string; priceCents: number }[],
  b: readonly { sizeId: string; priceCents: number }[],
) =>
  a.length === b.length &&
  a.every(
    (price) => b.find((other) => other.sizeId === price.sizeId)?.priceCents === price.priceCents,
  );

/** Só o que mudou nos dados e no preço, mais o version; null se nada mudou. */
export function productChanges(
  original: MenuProduct,
  values: ProductFormValues,
  menu: StaffMenu,
): UpdateMenuProductInput | null {
  const changes: Omit<UpdateMenuProductInput, 'version'> = {};
  const name = values.name.trim();
  const description = values.description.trim();
  if (name !== original.name) changes.name = name;
  if (description !== original.description) changes.description = description;
  if (values.featured !== original.featured) changes.featured = values.featured;
  if (values.categoryId !== original.categoryId) changes.categoryId = values.categoryId;
  const grid = gridOfCategory(menu, values.categoryId);
  if (grid && showsColor(grid) && values.color !== original.color) changes.color = values.color;
  if (grid) {
    if (values.priceMode === 'tier') {
      if (values.tierId !== original.tierId) changes.tierId = values.tierId;
    } else {
      const prices = ownPrices(values);
      // Da faixa para o preço próprio: tierId nulo e prices juntos.
      if (original.tierId !== null) Object.assign(changes, { tierId: null, prices });
      else if (!samePrices(prices, original.prices)) changes.prices = prices;
    }
  }
  return Object.keys(changes).length === 0 ? null : { version: original.version, ...changes };
}

export const sameIds = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((id, index) => id === b[index]);

export interface VariantPlan {
  updates: { id: string; input: UpdateMenuVariantInput }[];
  creates: CreateMenuVariantInput[];
  /** A ordem das linhas mudou: depois de criar, reordena com todas as variações. */
  reorder: boolean;
}

/** O que gravar nas variações: só o que mudou, as linhas novas e se a ordem mudou. */
export function variantPlan(original: MenuProduct, rows: readonly VariantRow[]): VariantPlan {
  const updates: VariantPlan['updates'] = [];
  const creates: CreateMenuVariantInput[] = [];
  for (const row of rows) {
    const name = row.name.trim();
    const priceCents = parseReais(row.price) ?? 0;
    const stored = original.variants.find((variant) => variant.id === row.id);
    if (!stored) {
      creates.push({ name, priceCents });
      continue;
    }
    const changes = {
      ...(name === stored.name ? {} : { name }),
      ...(priceCents === stored.priceCents ? {} : { priceCents }),
      ...(row.active === stored.active ? {} : { active: row.active }),
    };
    if (Object.keys(changes).length > 0) {
      updates.push({ id: stored.id, input: { version: stored.version, ...changes } });
    }
  }
  // As linhas novas nascem no fim: a ordem só muda se as antigas se trocaram ou se uma nova
  // ficou antes de uma antiga.
  const storedIds = original.variants.map((variant) => variant.id);
  const kept = rows.flatMap((row) =>
    row.id !== null && storedIds.includes(row.id) ? [row.id] : [],
  );
  const firstNew = rows.findIndex((row) => row.id === null);
  const newBeforeOld = firstNew !== -1 && rows.slice(firstNew).some((row) => row.id !== null);
  return { updates, creates, reorder: !sameIds(kept, storedIds) || newBeforeOld };
}
