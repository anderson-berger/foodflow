// Grupos de opções e opções do cardápio novo (spec 013, 4.5): textos, filtros e formulários.
// Moldes: modules/pizza-catalog/option-groups.ts (grupo com preço por tamanho) e
// modules/product-catalog/group-form.ts (grupo com preço único), sem importar nenhum dos dois.
import type {
  CreateMenuOptionGroupInput,
  CreateMenuOptionItemInput,
  MenuCategory,
  MenuOptionGroup,
  MenuOptionItem,
  MenuSize,
  StaffMenu,
  UpdateMenuOptionGroupInput,
  UpdateMenuOptionItemInput,
} from '@foodflow/contracts';
import { formatReais, parseReais } from './money';

/** O grupo tem opção de produto (combo). */
export const hasCombo = (group: MenuOptionGroup): boolean =>
  group.items.some((item) => item.variantId !== null);

/** "Escolha até 1", "Escolha de 1 a 3" ou "Opcional, até 3". */
export function groupRuleText(minSelect: number, maxSelect: number): string {
  if (minSelect === 0) return `Opcional, até ${maxSelect}`;
  if (minSelect === maxSelect) return maxSelect === 1 ? 'Escolha até 1' : `Escolha ${maxSelect}`;
  return `Escolha de ${minSelect} a ${maxSelect}`;
}

/** O nome da grade do grupo, ou "Sem tamanhos". */
export const groupGridName = (group: MenuOptionGroup, grids: StaffMenu['grids']): string =>
  grids.find((grid) => grid.id === group.gridId)?.name ?? 'Sem tamanhos';

const SHOWN = 3;
const namesText = (names: string[]): string =>
  names.length <= SHOWN
    ? names.join(', ')
    : `${names.slice(0, SHOWN).join(', ')} e mais ${names.length - SHOWN}`;

/** Onde o grupo aparece: as categorias e os produtos ligados a ele. */
export function groupPlacesText(groupId: string, menu: StaffMenu): string {
  const categories = menu.categories
    .filter((category) => category.optionGroupIds.includes(groupId))
    .map((category) => category.name);
  const products = menu.products
    .filter((product) => product.optionGroupIds.includes(groupId))
    .map((product) => product.name);
  const parts = [
    ...(categories.length > 0 ? [`Categorias: ${namesText(categories)}`] : []),
    ...(products.length > 0 ? [`Produtos: ${namesText(products)}`] : []),
  ];
  return parts.length === 0 ? 'Não aparece em nenhum lugar ainda' : parts.join(' · ');
}

/**
 * Os grupos que a categoria aceita (C4): o de grade, só na categoria da mesma grade; o sem grade
 * sempre, menos o que tem combo numa categoria com grade. `gridId` é o da categoria.
 */
export const groupsForCategory = (
  groups: readonly MenuOptionGroup[],
  gridId: string | null,
): MenuOptionGroup[] =>
  groups.filter((group) =>
    group.gridId !== null ? group.gridId === gridId : gridId === null || !hasCombo(group),
  );

/** "Coca-Cola · Lata 350 ml": o produto e a variação da opção de combo. */
export function comboLabel(item: MenuOptionItem, products: StaffMenu['products']): string {
  for (const product of products) {
    const variant = product.variants.find((candidate) => candidate.id === item.variantId);
    if (variant) return `${product.name} · ${variant.name}`;
  }
  return 'Produto indisponível';
}

/** O preço de uma opção de grupo sem grade: "Incluso" e "+ R$ 2,00" no combo, "R$ 5,00" no resto. */
export function optionPriceText(item: MenuOptionItem): string {
  const cents = item.priceCents ?? 0;
  if (item.variantId === null) return `R$ ${formatReais(cents)}`;
  return cents === 0 ? 'Incluso' : `+ R$ ${formatReais(cents)}`;
}

// Grupo

export interface GroupFormValues {
  name: string;
  minSelect: number;
  maxSelect: number;
  /** '' : sem grade. */
  gridId: string;
  allowPerPart: boolean;
}

/** Sem grupo, os valores de um novo. */
export function toGroupForm(group?: MenuOptionGroup): GroupFormValues {
  return group
    ? {
        name: group.name,
        minSelect: group.minSelect,
        maxSelect: group.maxSelect,
        gridId: group.gridId ?? '',
        allowPerPart: group.allowPerPart,
      }
    : { name: '', minSelect: 0, maxSelect: 1, gridId: '', allowPerPart: false };
}

// Com o campo apagado, o QInput numérico entrega texto vazio, que não é inteiro.
const inRange = (value: number, min: number, max: number) =>
  Number.isInteger(value) && value >= min && value <= max;

export function groupFormErrors(
  values: GroupFormValues,
): Partial<Record<'name' | 'minSelect' | 'maxSelect', string>> {
  const errors: Partial<Record<'name' | 'minSelect' | 'maxSelect', string>> = {};
  const length = values.name.trim().length;
  if (length < 1 || length > 40) errors.name = 'De 1 a 40 letras';
  if (!inRange(values.minSelect, 0, 20)) errors.minSelect = 'De 0 a 20';
  if (!inRange(values.maxSelect, 1, 20)) errors.maxSelect = 'De 1 a 20';
  else if (!errors.minSelect && values.minSelect > values.maxSelect) {
    errors.maxSelect = 'Não pode ser menor que o mínimo';
  }
  return errors;
}

export const toCreateGroup = (values: GroupFormValues): CreateMenuOptionGroupInput => ({
  name: values.name.trim(),
  minSelect: values.minSelect,
  maxSelect: values.maxSelect,
  // Sem grade, a escolha por parte não existe.
  allowPerPart: values.gridId !== '' && values.allowPerPart,
  ...(values.gridId === '' ? {} : { gridId: values.gridId }),
});

/** Só o que mudou, mais o version; null se nada mudou. A grade não muda. */
export function groupChanges(
  original: MenuOptionGroup,
  values: GroupFormValues,
): UpdateMenuOptionGroupInput | null {
  const name = values.name.trim();
  const ruleChanged =
    values.minSelect !== original.minSelect || values.maxSelect !== original.maxSelect;
  // Sem grade, a escolha por parte não existe.
  const perPart = original.gridId !== null && values.allowPerPart !== original.allowPerPart;
  if (name === original.name && !ruleChanged && !perPart) return null;
  return {
    version: original.version,
    ...(name === original.name ? {} : { name }),
    // O contrato exige o mínimo e o máximo juntos.
    ...(ruleChanged ? { minSelect: values.minSelect, maxSelect: values.maxSelect } : {}),
    ...(perPart ? { allowPerPart: values.allowPerPart } : {}),
  };
}

// Opção

export type OptionKind = 'addon' | 'combo';

export interface ItemFormValues {
  name: string;
  /** Só em grupo sem grade. */
  kind: OptionKind;
  /** Com grade: sizeId → texto da célula. */
  cells: Record<string, string>;
  /** Sem grade: o preço ou, no combo, o acréscimo. */
  price: string;
  /** O combo: a variação escolhida. */
  variantId: string;
}

/** Sem opção, a de criação. `sizes` são os da grade do grupo; [] sem grade. */
export function toItemForm(sizes: readonly MenuSize[], item?: MenuOptionItem): ItemFormValues {
  return {
    name: item?.name ?? '',
    kind: item?.variantId ? 'combo' : 'addon',
    cells: Object.fromEntries(
      sizes.map((size) => {
        const price = item?.prices.find((stored) => stored.sizeId === size.id);
        return [size.id, price ? formatReais(price.priceCents) : ''];
      }),
    ),
    price: item?.priceCents == null ? '' : formatReais(item.priceCents),
    variantId: item?.variantId ?? '',
  };
}

/** Erro por campo: 'name', 'price', 'variantId' ou o id do tamanho. */
export function itemFormErrors(
  form: ItemFormValues,
  group: MenuOptionGroup,
  sizes: readonly MenuSize[],
): Record<string, string> {
  const errors: Record<string, string> = {};
  const isCombo = group.gridId === null && form.kind === 'combo';
  const length = form.name.trim().length;
  if (!isCombo && (length < 1 || length > 60)) errors.name = 'De 1 a 60 letras';
  if (group.gridId !== null) {
    for (const size of sizes) {
      const text = form.cells[size.id] ?? '';
      if (text.trim() !== '' && parseReais(text) === null) errors[size.id] = 'Valor inválido';
    }
    return errors;
  }
  if (isCombo && form.variantId === '') errors.variantId = 'Escolha o produto';
  if (parseReais(form.price) === null) errors.price = 'Informe um valor, ou 0 se for incluso';
  return errors;
}

/** Os preços digitados por tamanho. Célula vazia fica de fora: a API cobra os tamanhos ativos. */
function itemPrices(form: ItemFormValues, sizes: readonly MenuSize[]) {
  return sizes.flatMap((size) => {
    const priceCents = parseReais(form.cells[size.id] ?? '');
    return priceCents === null ? [] : [{ sizeId: size.id, priceCents }];
  });
}

/** Só com o formulário válido. */
export function toCreateItem(
  form: ItemFormValues,
  group: MenuOptionGroup,
  sizes: readonly MenuSize[],
): CreateMenuOptionItemInput {
  if (group.gridId !== null) return { name: form.name.trim(), prices: itemPrices(form, sizes) };
  const priceCents = parseReais(form.price) ?? 0;
  return form.kind === 'combo'
    ? { variantId: form.variantId, priceCents }
    : { name: form.name.trim(), priceCents };
}

/** Só o que mudou, mais o version; null se nada mudou. Os preços por tamanho vão todos. */
export function itemChanges(
  original: MenuOptionItem,
  group: MenuOptionGroup,
  form: ItemFormValues,
  sizes: readonly MenuSize[],
): UpdateMenuOptionItemInput | null {
  const isCombo = original.variantId !== null;
  const name = form.name.trim();
  const nameChanged = !isCombo && name !== original.name;
  if (group.gridId !== null) {
    const prices = itemPrices(form, sizes);
    const pricesChanged =
      prices.length !== original.prices.length ||
      prices.some(
        (price) =>
          original.prices.find((stored) => stored.sizeId === price.sizeId)?.priceCents !==
          price.priceCents,
      );
    if (!nameChanged && !pricesChanged) return null;
    return {
      version: original.version,
      ...(nameChanged ? { name } : {}),
      ...(pricesChanged ? { prices } : {}),
    };
  }
  const priceCents = parseReais(form.price);
  const priceChanged = priceCents !== null && priceCents !== original.priceCents;
  if (!nameChanged && !priceChanged) return null;
  return {
    version: original.version,
    ...(nameChanged ? { name } : {}),
    ...(priceChanged ? { priceCents } : {}),
  };
}

/** As variações que um combo aceita, agrupadas por produto: só produto ativo de categoria sem grade. */
export interface ComboChoice {
  productId: string;
  productName: string;
  variants: { id: string; name: string }[];
}

export function comboChoices(menu: StaffMenu): ComboChoice[] {
  const noGrid = new Set(
    menu.categories.filter((category: MenuCategory) => category.gridId === null).map((c) => c.id),
  );
  return menu.products
    .filter((product) => product.active && noGrid.has(product.categoryId))
    .map((product) => ({
      productId: product.id,
      productName: product.name,
      variants: product.variants
        .filter((variant) => variant.active)
        .map((variant) => ({ id: variant.id, name: variant.name })),
    }))
    .filter((choice) => choice.variants.length > 0);
}
