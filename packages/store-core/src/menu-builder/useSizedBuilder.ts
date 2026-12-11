// O montador de item com tamanho e partes (spec 013, 4.1, 4.5, 4.6 e 9; molde do
// usePizzaBuilder). As telas só ligam botões a este estado; o preço vem do menu-pricing,
// o mesmo cálculo do servidor.
import type { PublicMenu, PublicSize, SizedItemInput } from '@foodflow/contracts';
import { quoteItem } from '@foodflow/menu-pricing';
import { computed, readonly, shallowRef, type Ref } from 'vue';
import { groupsOfItem, productOf, type MenuGroup, type ProductRef } from './menu.js';

/** Por itemId: as posições das partes que levam a opção, ou null para o item inteiro. */
type Options = ReadonlyMap<string, number[] | null>;

export interface SizedGroupCost {
  groupId: string;
  name: string;
  cents: number;
}

export interface SizedBreakdown {
  baseCents: number;
  groups: SizedGroupCost[];
}

/** O primeiro tamanho que aceita dividir; sem nenhum, o primeiro. */
const defaultSize = (sizes: readonly PublicSize[]): PublicSize | undefined =>
  sizes.find((size) => size.maxParts >= 2) ?? sizes[0];

const priceAt = (group: MenuGroup, item: MenuGroup['items'][number], sizeId: string) =>
  group.gridId ? item.prices.find((price) => price.sizeId === sizeId)?.priceCents : item.priceCents;

/** Cada grupo obrigatório sem escolha ganha a primeira opção grátis no tamanho, se houver. */
function withRequiredDefaults(
  groups: readonly MenuGroup[],
  sizeId: string,
  options: Options,
): Options {
  const result = new Map(options);
  for (const group of groups) {
    if (group.minSelect !== 1 || group.items.some((item) => result.has(item.id))) continue;
    const free = group.items.find((item) => !item.soldOut && priceAt(group, item, sizeId) === 0);
    if (free) result.set(free.id, null);
  }
  return result;
}

const wholeItemOnly = (options: Options): Options =>
  new Map([...options].filter(([, positions]) => positions === null));

export function useSizedBuilder(menu: Ref<PublicMenu>, productId: string) {
  // O produto de partida: define a grade do montador. Sem grade (ou sem o produto), o
  // montador fica vazio e as telas não deveriam abri-lo.
  const initial = productOf(menu.value, productId);
  const grid = computed(() => productOf(menu.value, productId)?.grid ?? null);
  const sizes = computed(() => grid.value?.sizes ?? []);

  const initialSizeId = defaultSize(sizes.value)?.id ?? '';
  const sizeId = shallowRef(initialSizeId);
  // Um produto esgotado ou de categoria sem grade não entra (decisão do ?produto=).
  const parts = shallowRef<string[]>(initial?.grid && !initial.product.soldOut ? [productId] : []);

  const size = computed(() => sizes.value.find((s) => s.id === sizeId.value));
  const maxParts = computed(() => size.value?.maxParts ?? 0);
  const isFull = computed(() => parts.value.length >= maxParts.value);
  const countOf = (id: string) => parts.value.filter((candidate) => candidate === id).length;
  const partLabel = computed(() => grid.value?.partLabel ?? '');
  const partLabelPlural = computed(() => grid.value?.partLabelPlural ?? '');

  /** Os grupos do item: os das partes ou, sem parte nenhuma, os do produto de partida. */
  const groups = computed<MenuGroup[]>(() => {
    const ids = parts.value.length > 0 ? parts.value : [productId];
    const owners = ids.flatMap((id) => productOf(menu.value, id) ?? []);
    return groupsOfItem(menu.value, owners);
  });

  const options = shallowRef<Options>(withRequiredDefaults(groups.value, initialSizeId, new Map()));

  /** Tira a escolha de opção que deixou de ter grupo e põe a grátis nos grupos obrigatórios novos. */
  function reconcileOptions() {
    const itemIds = new Set(groups.value.flatMap((group) => group.items.map((item) => item.id)));
    const kept = new Map([...options.value].filter(([itemId]) => itemIds.has(itemId)));
    options.value = withRequiredDefaults(groups.value, sizeId.value, kept);
  }

  /** As posições mudam de dono: as escolhas por parte deixam de fazer sentido. */
  function setParts(next: string[]) {
    const unchanged =
      next.length === parts.value.length && next.every((id, i) => id === parts.value[i]);
    if (unchanged) return;
    parts.value = next;
    options.value = wholeItemOnly(options.value);
    reconcileOptions();
  }

  /** Com "misturar categorias" desligado, a única categoria que ainda pode entrar. */
  const lockedCategoryId = computed<string | null>(() => {
    if (!grid.value || grid.value.allowMixedCategories || maxParts.value <= 1) return null;
    const first = parts.value[0];
    return first ? (productOf(menu.value, first)?.category.id ?? null) : null;
  });

  /** Falso se o produto não existe, é de outra grade, está esgotado ou fere a mistura de categorias. */
  function canAddPart(id: string): boolean {
    const found = productOf(menu.value, id);
    if (!found || !grid.value || found.category.gridId !== grid.value.id) return false;
    if (found.product.soldOut) return false;
    const locked = lockedCategoryId.value;
    return locked === null || found.category.id === locked;
  }

  function addPart(id: string) {
    if (!canAddPart(id)) return;
    if (maxParts.value === 1) setParts([id]);
    else if (!isFull.value) setParts([...parts.value, id]);
  }

  function removePart(position: number) {
    if (parts.value[position] !== undefined) setParts(parts.value.toSpliced(position, 1));
  }

  function sizeById(id: string): PublicSize {
    const found = sizes.value.find((s) => s.id === id);
    if (!found) throw new Error(`sized builder: unknown size ${id}`);
    return found;
  }

  const excessFor = (target: PublicSize) => Math.max(0, parts.value.length - target.maxParts);

  function requestSize(id: string): { ok: true } | { ok: false; mustRemove: number } {
    const mustRemove = excessFor(sizeById(id));
    if (mustRemove > 0) return { ok: false, mustRemove };
    sizeId.value = id;
    return { ok: true };
  }

  function applySize(id: string, positionsToRemove: readonly number[]) {
    const mustRemove = excessFor(sizeById(id));
    const removed = new Set(positionsToRemove);
    const valid =
      positionsToRemove.length === mustRemove &&
      removed.size === mustRemove &&
      positionsToRemove.every((position) => parts.value[position] !== undefined);
    if (!valid) throw new Error(`sized builder: expected ${mustRemove} positions to remove`);
    sizeId.value = id;
    setParts(parts.value.filter((_, position) => !removed.has(position)));
  }

  const groupOf = (itemId: string): MenuGroup | undefined =>
    groups.value.find((group) => group.items.some((item) => item.id === itemId));

  function toggleOption(itemId: string) {
    const group = groupOf(itemId);
    if (!group) return;
    const next = new Map(options.value);
    const chosen = group.items.filter((item) => next.has(item.id));

    if (next.has(itemId)) {
      // Um grupo obrigatório não fica vazio.
      if (group.minSelect === 1 && chosen.length === 1) return;
      next.delete(itemId);
    } else {
      // Uma opção esgotada não liga; desligar sempre pode.
      if (group.items.find((item) => item.id === itemId)?.soldOut) return;
      if (group.maxSelect === 1) chosen.forEach((item) => next.delete(item.id));
      else if (chosen.length >= group.maxSelect) return;
      next.set(itemId, null);
    }
    options.value = next;
  }

  /** Só vale para opção ligada, em grupo que permite escolha por parte. Lista vazia é o item inteiro. */
  function setOptionParts(itemId: string, positions: readonly number[] | null) {
    if (!options.value.has(itemId) || !groupOf(itemId)?.allowPerPart) return;
    const sorted = [...new Set(positions)].sort((a, b) => a - b);
    options.value = new Map(options.value).set(itemId, sorted.length > 0 ? sorted : null);
  }

  const input = computed<SizedItemInput>(() => ({
    kind: 'sized',
    sizeId: sizeId.value,
    parts: parts.value.map((id, position) => ({ position, productId: id })),
    // Na ordem dos grupos do item, e não na ordem em que o cliente tocou.
    options: groups.value.flatMap((group) =>
      group.items.flatMap((item) => {
        const positions = options.value.get(item.id);
        if (positions === undefined) return [];
        return [{ itemId: item.id, ...(positions ? { parts: [...positions] } : {}) }];
      }),
    ),
    quantity: 1,
  }));

  const result = computed(() => quoteItem(menu.value, input.value));

  const breakdown = computed<SizedBreakdown | null>(() => {
    if (!result.value.ok) return null;
    const { quote } = result.value;
    const costs = groups.value.map((group) => ({
      groupId: group.id,
      name: group.name,
      cents: quote.options
        .filter((option) => option.groupId === group.id)
        .reduce((sum, option) => sum + option.priceCents, 0),
    }));
    return { baseCents: quote.baseCents, groups: costs.filter((group) => group.cents > 0) };
  });

  /** Depois de recarregar o cardápio: tira o que não existe mais ou esgotou. */
  function prune() {
    const target = size.value ?? defaultSize(sizes.value);
    sizeId.value = target?.id ?? '';

    const usable = (id: string): ProductRef | undefined => {
      const found = productOf(menu.value, id);
      return found && found.category.gridId === grid.value?.id && !found.product.soldOut
        ? found
        : undefined;
    };
    let kept = parts.value.filter((id) => usable(id));
    if (grid.value && !grid.value.allowMixedCategories) {
      const first = kept[0] ? usable(kept[0])?.category.id : undefined;
      kept = kept.filter((id) => usable(id)?.category.id === first);
    }
    // O corte cobre o tamanho trocado, ou alterado, que aceita menos partes.
    setParts(kept.slice(0, target?.maxParts ?? 0));

    const soldOutOrGone = (itemId: string) =>
      groupOf(itemId)?.items.find((item) => item.id === itemId)?.soldOut !== false;
    const left = new Map([...options.value].filter(([itemId]) => !soldOutOrGone(itemId)));
    options.value = withRequiredDefaults(groups.value, sizeId.value, left);
  }

  return {
    grid,
    sizes,
    partLabel,
    partLabelPlural,
    sizeId: readonly(sizeId),
    parts: computed<readonly string[]>(() => parts.value),
    options: computed<Options>(() => options.value),
    groups,
    size,
    maxParts,
    isFull,
    countOf,
    addPart,
    canAddPart,
    removePart,
    lockedCategoryId,
    requestSize,
    applySize,
    toggleOption,
    setOptionParts,
    input,
    result,
    breakdown,
    prune,
  };
}

export type SizedBuilder = ReturnType<typeof useSizedBuilder>;
